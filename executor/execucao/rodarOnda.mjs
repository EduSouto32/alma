// Roda as partes de uma onda: um worktree por parte, todos criados da integração no começo da onda, e até
// `maximoSimultaneo` partes ao mesmo tempo. Cada desfecho vai para o registro.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { criarWorktree } from "../worktrees/criarWorktree.mjs";
import { primeiraTentativaLivre } from "../worktrees/primeiraTentativaLivre.mjs";
import { resolverBase } from "../worktrees/resolverBase.mjs";
import { PASTA_DOS_LOGS, caminhosDosLogs } from "./caminhosDosLogs.mjs";
import { removerSemPerder } from "./removerSemPerder.mjs";
import { rodarComLimite } from "./rodarComLimite.mjs";
import { rodarUmaParte } from "./rodarUmaParte.mjs";

export const MAXIMO_DE_PARTES_SIMULTANEAS = 8;

/**
 * @param {{
 *   escolhidas: ({ parte: import("../plano/validarPlano.mjs").Parte } & import("./escolherExecutor.mjs").Escolha)[], contexto: object
 * }} dados cada parte vem com o executor escolhido para ela. contexto: execucao, check, raizDoRepo, branchDaIntegracao, pastaTemporaria, pastaDaExecucao, escritor, filaDoGit,
 *   adaptadores, avisar, notas (lista que recebe o que o dono precisa ver), e opcionalmente sinal, maximoSimultaneo,
 *   prazoDoAdaptadorEmMs, prazoDoCheckEmMs, rodarCheck, revisor, prazoDoRevisorEmMs
 * Erro de infraestrutura (registro, worktree, git) sobe depois de as partes já em andamento terminarem; nenhuma nova começa.
 */
export async function rodarOnda({ escolhidas, contexto }) {
  await mkdir(path.join(contexto.pastaDaExecucao, PASTA_DOS_LOGS), { recursive: true });
  const base = await resolverBase({ raizDoRepo: contexto.raizDoRepo, base: contexto.branchDaIntegracao });
  const trabalhos = [];
  for (const escolhida of escolhidas) {
    const { parte } = escolhida;
    if (contexto.sinal?.aborted) break;
    try {
      const dadosDoWorktree = { raizDoRepo: contexto.raizDoRepo, execucao: contexto.execucao, parte: parte.id, pastaTemporaria: contexto.pastaTemporaria };
      const registradas = contexto.escritor.registro().partes.find((item) => item.id === parte.id).tentativas;
      const tentativa = await primeiraTentativaLivre({ ...dadosDoWorktree, aPartirDe: registradas + 1 });
      const { pasta, branch } = await criarWorktree({ ...dadosDoWorktree, tentativa, base });
      trabalhos.push({ ...escolhida, worktree: { pasta, branch, base, tentativa } });
    } catch (erro) {
      trabalhos.push({ ...escolhida, falhaNaCriacao: `${erro.name}: ${erro.message}` });
    }
  }
  const iniciados = new Set();
  try {
    await rodarComLimite(trabalhos, contexto.maximoSimultaneo ?? MAXIMO_DE_PARTES_SIMULTANEAS, (trabalho) => {
      if (contexto.sinal?.aborted) return undefined; // interrompida antes de começar: continua pendente
      iniciados.add(trabalho);
      return rodarTrabalho(trabalho, contexto);
    });
  } finally {
    await removerWorktreesSemUso(trabalhos.filter((trabalho) => trabalho.worktree && !iniciados.has(trabalho)), contexto);
  }
}

/** Interrupção ou erro de infraestrutura: o worktree de quem nem começou não tem trabalho e sai. */
async function removerWorktreesSemUso(trabalhos, contexto) {
  for (const { parte, worktree } of trabalhos) {
    const nota = await contexto.filaDoGit(() =>
      removerSemPerder({
        raizDoRepo: contexto.raizDoRepo,
        execucao: contexto.execucao,
        parte: parte.id,
        pastaTemporaria: contexto.pastaTemporaria,
        tentativa: worktree.tentativa,
        base: contexto.branchDaIntegracao,
      }),
    );
    if (nota) contexto.notas.push(`${parte.id}: ${nota}`);
  }
}

async function rodarTrabalho({ parte, executor, motivoDaTroca, worktree, falhaNaCriacao }, contexto) {
  const { escritor } = contexto;
  const tentativa = escritor.registro().partes.find((item) => item.id === parte.id).tentativas + 1;
  const logs = caminhosDosLogs(contexto.pastaDaExecucao, parte.id, tentativa);
  await escritor.mudarParte(parte.id, "rodando", { log: logs.agy, worktree: worktree ?? null, executor, motivoDaTroca });
  contexto.avisar(motivoDaTroca ? `${parte.id}: rodando no ${executor} (${motivoDaTroca})` : `${parte.id}: rodando`);
  const desfecho = falhaNaCriacao
    ? { estado: "falhou", resumo: `não deu para criar o worktree: ${falhaNaCriacao}` }
    : await rodarUmaParte({
        parte,
        worktree,
        logs,
        execucao: contexto.execucao,
        check: contexto.check,
        branchDaIntegracao: contexto.branchDaIntegracao,
        raizDoRepo: contexto.raizDoRepo,
        pastaTemporaria: contexto.pastaTemporaria,
        adaptador: contexto.adaptadores[executor],
        filaDoGit: contexto.filaDoGit,
        sinal: contexto.sinal,
        prazoDoAdaptadorEmMs: contexto.prazoDoAdaptadorEmMs,
        prazoDoCheckEmMs: contexto.prazoDoCheckEmMs,
        rodarCheck: contexto.rodarCheck,
        revisor: contexto.revisor,
        prazoDoRevisorEmMs: contexto.prazoDoRevisorEmMs,
      });
  if (desfecho.nota) contexto.notas.push(`${parte.id}: ${desfecho.nota}`);
  await escritor.mudarParte(parte.id, desfecho.estado, { resumo: desfecho.resumo, log: desfecho.log, sha: desfecho.sha });
  contexto.avisar(`${parte.id}: ${desfecho.estado}`);
}
