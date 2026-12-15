// Roda as partes de uma onda: um worktree por parte, todos criados da integração no começo da onda, e até
// `maximoSimultaneo` partes ao mesmo tempo. Cada desfecho vai para o registro.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { createWorktree } from "../worktrees/createWorktree.mjs";
import { firstFreeAttempt } from "../worktrees/firstFreeAttempt.mjs";
import { resolveBase } from "../worktrees/resolveBase.mjs";
import { LOGS_FOLDER, logPaths } from "./logPaths.mjs";
import { removeWithoutLoss } from "./removeWithoutLoss.mjs";
import { runWithLimit } from "./runWithLimit.mjs";
import { runOnePart } from "./runOnePart.mjs";

export const MAX_CONCURRENT_PARTS = 8;

/**
 * @param {{
 *   escolhidas: ({ parte: import("../plan/validatePlan.mjs").Parte } & import("./chooseExecutor.mjs").Escolha)[], contexto: object
 * }} dados cada parte vem com o executor escolhido para ela. contexto: execucao, check, raizDoRepo, branchDaIntegracao, pastaTemporaria, pastaDaExecucao, escritor, filaDoGit,
 *   adaptadores, avisar, notas (lista que recebe o que o dono precisa ver), e opcionalmente sinal, maximoSimultaneo,
 *   prazoDoAdaptadorEmMs, prazoDoCheckEmMs, runCheck, reviewer, prazoDoRevisorEmMs
 * Erro de infraestrutura (registro, worktree, git) sobe depois de as partes já em andamento terminarem; nenhuma nova começa.
 */
export async function runWave({ escolhidas, contexto }) {
  await mkdir(path.join(contexto.pastaDaExecucao, LOGS_FOLDER), { recursive: true });
  const base = await resolveBase({ raizDoRepo: contexto.raizDoRepo, base: contexto.branchDaIntegracao });
  const trabalhos = [];
  for (const escolhida of escolhidas) {
    const { parte } = escolhida;
    if (contexto.sinal?.aborted) break;
    try {
      const dadosDoWorktree = { raizDoRepo: contexto.raizDoRepo, execucao: contexto.execucao, parte: parte.id, pastaTemporaria: contexto.pastaTemporaria };
      const registradas = contexto.escritor.registro().partes.find((item) => item.id === parte.id).tentativas;
      const tentativa = await firstFreeAttempt({ ...dadosDoWorktree, aPartirDe: registradas + 1 });
      const { pasta, branch } = await createWorktree({ ...dadosDoWorktree, tentativa, base });
      trabalhos.push({ ...escolhida, worktree: { pasta, branch, base, tentativa } });
    } catch (erro) {
      trabalhos.push({ ...escolhida, falhaNaCriacao: `${erro.name}: ${erro.message}` });
    }
  }
  const iniciados = new Set();
  try {
    await runWithLimit(trabalhos, contexto.maximoSimultaneo ?? MAX_CONCURRENT_PARTS, (trabalho) => {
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
      removeWithoutLoss({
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
  const logs = logPaths(contexto.pastaDaExecucao, parte.id, tentativa);
  await escritor.mudarParte(parte.id, "rodando", { log: logs.agy, worktree: worktree ?? null, executor, motivoDaTroca });
  contexto.avisar(motivoDaTroca ? `${parte.id}: rodando no ${executor} (${motivoDaTroca})` : `${parte.id}: rodando`);
  const desfecho = falhaNaCriacao
    ? { estado: "falhou", resumo: `não deu para criar o worktree: ${falhaNaCriacao}` }
    : await runOnePart({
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
        runCheck: contexto.runCheck,
        reviewer: contexto.reviewer,
        prazoDoRevisorEmMs: contexto.prazoDoRevisorEmMs,
      });
  if (desfecho.nota) contexto.notas.push(`${parte.id}: ${desfecho.nota}`);
  await escritor.mudarParte(parte.id, desfecho.estado, { resumo: desfecho.resumo, log: desfecho.log, sha: desfecho.sha });
  contexto.avisar(`${parte.id}: ${desfecho.estado}`);
}
