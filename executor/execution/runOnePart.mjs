// O caminho de uma parte dentro da onda: adaptador → registro do trabalho → check → (revisão ou junção na integração).
// Nunca lança: todo desfecho, inclusive erro e interrupção, volta como estado e resumo para o registro.
import { ROLES } from "../plan/roles.mjs";
import { verifyCheck, recordWork } from "./checkPart.mjs";
import { withPending, interrompida, mergeAndComplete, mantida, removePartWorktree } from "./partOutcomes.mjs";
import { reviewPart } from "./reviewPart.mjs";
import { runCheck as rodarCheckPadrao } from "./runCheck.mjs";

/**
 * @param {{
 *   parte: import("../plan/validatePlan.mjs").Parte, execucao: string, check: string,
 *   worktree: { pasta: string, branch: string, base: string }, branchDaIntegracao: string,
 *   raizDoRepo: string, pastaTemporaria: string, logs: ReturnType<typeof import("./logPaths.mjs").logPaths>,
 *   adaptador: (parte: object, opcoes: { pasta: string, registro: string, prazoEmMs?: number, sinal?: AbortSignal }) => Promise<{ status: string, resumo: string, pendente: string, unrequestedFiles: string[] }>,
 *   reviewer?: Function, prazoDoRevisorEmMs?: number,
 *   filaDoGit: <T>(tarefa: () => Promise<T>) => Promise<T>, sinal?: AbortSignal,
 *   prazoDoAdaptadorEmMs?: number, prazoDoCheckEmMs?: number, runCheck?: typeof rodarCheckPadrao
 * }} dados
 * @returns {Promise<import("./partOutcomes.mjs").DesfechoDaParte>}
 */
export async function runOnePart(dados) {
  const { parte, worktree, logs } = dados;
  try {
    const resposta = await dados.adaptador(parte, { pasta: worktree.pasta, registro: logs.agy, prazoEmMs: dados.prazoDoAdaptadorEmMs, sinal: dados.sinal });
    if (dados.sinal?.aborted) return interrompida(dados, logs.agy);
    if (resposta.status !== "PRONTO") {
      return { ...mantida(dados, `${resposta.status}: ${withPending(resposta)}`, "bloqueada"), log: logs.agy };
    }
    if (resposta.unrequestedFiles.length > 0) {
      return { ...mantida(dados, `a parte só lê e mexeu em: ${resposta.unrequestedFiles.join(", ")}`, "falhou"), log: logs.agy };
    }
    return ROLES[parte.papel].escreve ? await concluirParteQueEscreve(dados, resposta) : await concluirParteQueLe(dados, resposta);
  } catch (erro) {
    if (dados.sinal?.aborted) return interrompida(dados, logs.agy, erro);
    return { ...mantida(dados, `${erro.name}: ${erro.message}`, "falhou"), log: logs.agy };
  }
}

async function concluirParteQueLe(dados, resposta) {
  const nota = await removePartWorktree(dados);
  return { estado: "pronta", resumo: [withPending(resposta), nota].filter(Boolean).join("\n"), ...(nota && { nota }) };
}

async function concluirParteQueEscreve(dados, resposta) {
  const { parte, logs } = dados;
  const registrado = await recordWork(dados);
  const falhaDoCheck = await verifyCheck(dados, logs.check, registrado.sha);
  if (falhaDoCheck) return falhaDoCheck;
  const resumo = [withPending(resposta), registrado.commitou ? null : "sem mudança nos arquivos"].filter(Boolean).join("\n");
  if (parte.revisar === true) return reviewPart(dados, { resumo, registrado });
  return mergeAndComplete(dados, resumo, logs.check, registrado.sha);
}
