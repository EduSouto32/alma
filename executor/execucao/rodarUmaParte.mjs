// O caminho de uma parte dentro da onda: adaptador → registro do trabalho → check → (revisão ou junção na integração).
// Nunca lança: todo desfecho, inclusive erro e interrupção, volta como estado e resumo para o registro.
import { PAPEIS } from "../plano/papeis.mjs";
import { juntarParteNaIntegracao } from "../worktrees/juntarParteNaIntegracao.mjs";
import { registrarTrabalhoDaParte } from "../worktrees/registrarTrabalhoDaParte.mjs";
import { descreverFalhaDoCheck } from "./descreverFalhaDoCheck.mjs";
import { removerSemPerder } from "./removerSemPerder.mjs";
import { rodarCheck as rodarCheckPadrao } from "./rodarCheck.mjs";

/**
 * nota: o que o dono precisa saber do worktree que ficou (a lista do que sobrou), para a saída final.
 * @typedef {{ estado: "pronta" | "falhou" | "bloqueada" | "aguardando-revisao", resumo: string, log?: string, nota?: string }} DesfechoDaParte
 */

export const RESUMO_DA_INTERRUPCAO = "interrompida";

const comPendente = (resposta) => (resposta.pendente.trim() === "" ? resposta.resumo : `${resposta.resumo}\nPendente: ${resposta.pendente}`);

/** O assunto é curto e fixo; a tarefa vai no corpo. */
export const mensagemDoCommitDaParte = (parte) => `parte ${parte.id}\n\n${parte.tarefa.trim()}`;

/**
 * @param {{
 *   parte: import("../plano/validarPlano.mjs").Parte, execucao: string, check: string,
 *   worktree: { pasta: string, branch: string, base: string }, branchDaIntegracao: string,
 *   raizDoRepo: string, pastaTemporaria: string, logs: { agy: string, check: string },
 *   adaptador: (parte: object, opcoes: { pasta: string, registro: string, prazoEmMs?: number, sinal?: AbortSignal }) => Promise<{ status: string, resumo: string, pendente: string, arquivosSemPedido: string[] }>,
 *   filaDoGit: <T>(tarefa: () => Promise<T>) => Promise<T>, sinal?: AbortSignal,
 *   prazoDoAdaptadorEmMs?: number, prazoDoCheckEmMs?: number, rodarCheck?: typeof rodarCheckPadrao
 * }} dados
 * @returns {Promise<DesfechoDaParte>}
 */
export async function rodarUmaParte(dados) {
  const { parte, worktree, logs } = dados;
  try {
    const resposta = await dados.adaptador(parte, { pasta: worktree.pasta, registro: logs.agy, prazoEmMs: dados.prazoDoAdaptadorEmMs, sinal: dados.sinal });
    if (dados.sinal?.aborted) return interrompida(dados, logs.agy);
    if (resposta.status !== "PRONTO") {
      return { ...mantida(dados, `${resposta.status}: ${comPendente(resposta)}`, "bloqueada"), log: logs.agy };
    }
    if (resposta.arquivosSemPedido.length > 0) {
      return { ...mantida(dados, `a parte só lê e mexeu em: ${resposta.arquivosSemPedido.join(", ")}`, "falhou"), log: logs.agy };
    }
    return PAPEIS[parte.papel].escreve ? await concluirParteQueEscreve(dados, resposta) : await concluirParteQueLe(dados, resposta);
  } catch (erro) {
    if (dados.sinal?.aborted) return interrompida(dados, logs.agy, erro);
    return { ...mantida(dados, `${erro.name}: ${erro.message}`, "falhou"), log: logs.agy };
  }
}

/** Desfecho em que o worktree fica para inspeção. */
function mantida(dados, resumo, estado) {
  return { estado, resumo, nota: `worktree mantido em ${dados.worktree.pasta} (parte ${dados.parte.id}: ${estado})` };
}

/** O erro vai junto: quase sempre é só o efeito do abort, mas pode ser uma falha real que coincidiu com ele. */
function interrompida(dados, log, erro) {
  const resumo = erro ? `${RESUMO_DA_INTERRUPCAO} (${erro.name}: ${erro.message})` : RESUMO_DA_INTERRUPCAO;
  return { ...mantida(dados, resumo, "falhou"), log };
}

async function concluirParteQueLe(dados, resposta) {
  const nota = await removerWorktreeDaParte(dados);
  return { estado: "pronta", resumo: [comPendente(resposta), nota].filter(Boolean).join("\n"), ...(nota && { nota }) };
}

async function concluirParteQueEscreve(dados, resposta) {
  const { parte, worktree, logs } = dados;
  const registrado = await registrarTrabalhoDaParte({
    pasta: worktree.pasta,
    base: worktree.base,
    arquivos: parte.arquivos,
    mensagem: mensagemDoCommitDaParte(parte),
  });
  const resultadoDoCheck = await (dados.rodarCheck ?? rodarCheckPadrao)({
    comando: dados.check, cwd: worktree.pasta, log: logs.check, prazoEmMs: dados.prazoDoCheckEmMs, sinal: dados.sinal,
  });
  if (resultadoDoCheck.abortado) return interrompida(dados, logs.check);
  if (resultadoDoCheck.codigo !== 0 || resultadoDoCheck.prazoEsgotado) {
    return { ...mantida(dados, descreverFalhaDoCheck(resultadoDoCheck, logs.check, dados.prazoDoCheckEmMs), "falhou"), log: logs.check };
  }
  const resumo = [comPendente(resposta), registrado.commitou ? null : "sem mudança nos arquivos"].filter(Boolean).join("\n");
  if (parte.revisar === true) {
    return {
      estado: "aguardando-revisao",
      resumo: `${resumo}\nbranch ${worktree.branch} mantida para a revisão`,
      log: logs.check,
      nota: `worktree mantido em ${worktree.pasta} (parte ${parte.id}: aguardando a revisão, branch ${worktree.branch})`,
    };
  }
  await dados.filaDoGit(() =>
    juntarParteNaIntegracao({ raizDoRepo: dados.raizDoRepo, branchDaIntegracao: dados.branchDaIntegracao, branchDaParte: worktree.branch, mensagem: `junta a parte ${parte.id}` }),
  );
  const nota = await removerWorktreeDaParte(dados);
  return { estado: "pronta", resumo: [resumo, nota].filter(Boolean).join("\n"), log: logs.check, ...(nota && { nota }) };
}

function removerWorktreeDaParte(dados) {
  return dados.filaDoGit(() =>
    removerSemPerder({
      raizDoRepo: dados.raizDoRepo,
      execucao: dados.execucao,
      parte: dados.parte.id,
      pastaTemporaria: dados.pastaTemporaria,
      base: dados.branchDaIntegracao,
    }),
  );
}
