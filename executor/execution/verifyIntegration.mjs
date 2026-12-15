// The plan's full check, run in a worktree of the integration, after all the parts are ready.
import { createWorktree } from "../worktrees/createWorktree.mjs";
import { finalCheckLogPath } from "./logPaths.mjs";
import { describeCheckFailure } from "./describeCheckFailure.mjs";
import { firstFreeAttempt } from "../worktrees/firstFreeAttempt.mjs";
import { removeWithoutLoss } from "./removeWithoutLoss.mjs";
import { CHECK_TIMEOUT_MS, runCheck as runDefaultCheck } from "./runCheck.mjs";

/** An id the plan does not use, so the check's worktree does not match any part's. */
function checkWorktreeId(partIds) {
  let id = "check-final";
  while (partIds.includes(id)) id += "-x";
  return id;
}

/**
 * Never throws: the result, including the error, goes back to the record. `note` says what the owner needs to see (worktree kept and what remained).
 * @returns {Promise<{ green: boolean, log: string, reason: string | null, note: string | null }>}
 */
export async function verifyIntegration({
  repoRoot, execution, integrationBranch, tempFolder, executionFolder, check, partIds, gitQueue,
  timeoutMs = CHECK_TIMEOUT_MS, runCheck = runDefaultCheck, signal,
}) {
  const log = finalCheckLogPath(executionFolder);
  const part = checkWorktreeId(partIds);
  let folder = null;
  let attempt = 1;
  try {
    attempt = await firstFreeAttempt({ repoRoot, execution, part, tempFolder });
    ({ folder } = await createWorktree({ repoRoot, execution, part, tempFolder, attempt, base: integrationBranch }));
    const result = await runCheck({ command: check, cwd: folder, log, timeoutMs, signal });
    if (result.aborted || result.code !== 0 || result.timedOut) {
      return { green: false, log, reason: describeCheckFailure(result, log, timeoutMs), note: `worktree of the final check kept at ${folder}` };
    }
    const note = await gitQueue(() => removeWithoutLoss({ repoRoot, execution, part, tempFolder, attempt, base: integrationBranch }));
    return { green: true, log, reason: null, note };
  } catch (error) {
    return { green: false, log, reason: `${error.name}: ${error.message}`, note: folder && `worktree of the final check kept at ${folder}` };
  }
}
