// The plan's full check, run in a worktree of the integration, after all the parts are ready.
import { createWorktree } from "../worktrees/createWorktree.mjs";
import { finalCheckLogPath } from "./logPaths.mjs";
import { describeCheckFailure } from "./describeCheckFailure.mjs";
import { firstFreeAttempt } from "../worktrees/firstFreeAttempt.mjs";
import { removeWithoutLoss } from "./removeWithoutLoss.mjs";
import { CHECK_TIMEOUT_MS, runCheck as runDefaultCheck } from "./runCheck.mjs";

/** An id the plan does not use, so the check's worktree does not match any part's. */
function checkWorktreeId(idsDasPartes) {
  let id = "check-final";
  while (idsDasPartes.includes(id)) id += "-x";
  return id;
}

/**
 * Never throws: the result, including the error, goes back to the record. `nota` says what the owner needs to see (worktree kept and what remained).
 * @returns {Promise<{ verde: boolean, log: string, motivo: string | null, nota: string | null }>}
 */
export async function verifyIntegration({
  raizDoRepo, execucao, branchDaIntegracao, pastaTemporaria, pastaDaExecucao, check, idsDasPartes, filaDoGit,
  prazoEmMs = CHECK_TIMEOUT_MS, runCheck = runDefaultCheck, sinal,
}) {
  const log = finalCheckLogPath(pastaDaExecucao);
  const parte = checkWorktreeId(idsDasPartes);
  let folder = null;
  let tentativa = 1;
  try {
    tentativa = await firstFreeAttempt({ raizDoRepo, execucao, parte, pastaTemporaria });
    ({ pasta: folder } = await createWorktree({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa, base: branchDaIntegracao }));
    const result = await runCheck({ comando: check, cwd: folder, log, prazoEmMs, sinal });
    if (result.abortado || result.codigo !== 0 || result.prazoEsgotado) {
      return { verde: false, log, motivo: describeCheckFailure(result, log, prazoEmMs), nota: `worktree of the final check kept at ${folder}` };
    }
    const nota = await filaDoGit(() => removeWithoutLoss({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa, base: branchDaIntegracao }));
    return { verde: true, log, motivo: null, nota };
  } catch (error) {
    return { verde: false, log, motivo: `${error.name}: ${error.message}`, nota: folder && `worktree of the final check kept at ${folder}` };
  }
}
