// The path of a part inside the wave: adapter → record of the work → check → (review or merge into the integration).
// Never throws: every outcome, including error and interruption, comes back as a state and summary for the record.
import { ROLES } from "../plan/roles.mjs";
import { verifyCheck, recordWork } from "./checkPart.mjs";
import { withPending, interrompida, mergeAndComplete, mantida, removePartWorktree } from "./partOutcomes.mjs";
import { reviewPart } from "./reviewPart.mjs";
import { runCheck as runDefaultCheck } from "./runCheck.mjs";

/**
 * @param {{
 *   parte: import("../plan/validatePlan.mjs").Parte, execucao: string, check: string,
 *   worktree: { pasta: string, branch: string, base: string }, branchDaIntegracao: string,
 *   raizDoRepo: string, pastaTemporaria: string, logs: ReturnType<typeof import("./logPaths.mjs").logPaths>,
 *   adaptador: (parte: object, opcoes: { pasta: string, registro: string, prazoEmMs?: number, sinal?: AbortSignal }) => Promise<{ status: string, resumo: string, pendente: string, unrequestedFiles: string[] }>,
 *   reviewer?: Function, prazoDoRevisorEmMs?: number,
 *   filaDoGit: <T>(task: () => Promise<T>) => Promise<T>, sinal?: AbortSignal,
 *   prazoDoAdaptadorEmMs?: number, prazoDoCheckEmMs?: number, runCheck?: typeof runDefaultCheck
 * }} dados
 * @returns {Promise<import("./partOutcomes.mjs").DesfechoDaParte>}
 */
export async function runOnePart(dados) {
  const { parte, worktree, logs } = dados;
  try {
    const response = await dados.adaptador(parte, { pasta: worktree.pasta, registro: logs.agy, prazoEmMs: dados.prazoDoAdaptadorEmMs, sinal: dados.sinal });
    if (dados.sinal?.aborted) return interrompida(dados, logs.agy);
    if (response.status !== "PRONTO") {
      return { ...mantida(dados, `${response.status}: ${withPending(response)}`, "bloqueada"), log: logs.agy };
    }
    if (response.unrequestedFiles.length > 0) {
      return { ...mantida(dados, `the read-only part changed: ${response.unrequestedFiles.join(", ")}`, "falhou"), log: logs.agy };
    }
    return ROLES[parte.papel].escreve ? await completePartThatWrites(dados, response) : await completePartThatReads(dados, response);
  } catch (error) {
    if (dados.sinal?.aborted) return interrompida(dados, logs.agy, error);
    return { ...mantida(dados, `${error.name}: ${error.message}`, "falhou"), log: logs.agy };
  }
}

async function completePartThatReads(dados, response) {
  const nota = await removePartWorktree(dados);
  return { estado: "pronta", resumo: [withPending(response), nota].filter(Boolean).join("\n"), ...(nota && { nota }) };
}

async function completePartThatWrites(dados, response) {
  const { parte, logs } = dados;
  const registrado = await recordWork(dados);
  const checkFailure = await verifyCheck(dados, logs.check, registrado.sha);
  if (checkFailure) return checkFailure;
  const resumo = [withPending(response), registrado.commitou ? null : "no change in the files"].filter(Boolean).join("\n");
  if (parte.revisar === true) return reviewPart(dados, { resumo, registrado });
  return mergeAndComplete(dados, resumo, logs.check, registrado.sha);
}
