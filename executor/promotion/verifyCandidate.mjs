// Runs the plan's check on the candidate, in its own worktree. Red keeps the worktree and throws.
import { describeCheckFailure } from "../execution/describeCheckFailure.mjs";
import { CHECK_TIMEOUT_MS, runCheck as runCheckDefault } from "../execution/runCheck.mjs";
import { createWorktree } from "../worktrees/createWorktree.mjs";
import { SOUL_AGENTS_IDENTITY } from "../worktrees/soulAgentsIdentity.mjs";
import { runGit, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";
import { firstFreeAttempt } from "../worktrees/firstFreeAttempt.mjs";
import { PromotionFailure } from "./promotionFailure.mjs";

/** An id the plan does not use, so the check's worktree does not match any part's. */
function checkWorktreeId(partIds) {
  let id = "check-promotion";
  while (partIds.includes(id)) id += "-x";
  return id;
}

/** The candidate is disposable (its tree goes to the real commit): the clean worktree and the temporary branch are removed. Never throws. */
async function removeCheckWorktree({ repoRoot, folder, branch, candidate, git }) {
  try {
    await git(["worktree", "remove", folder], { cwd: repoRoot, timeoutMs: LONG_TIMEOUT_MS });
    await git(["update-ref", "-d", `refs/heads/${branch}`, candidate], { cwd: repoRoot });
    return null;
  } catch (error) {
    return `check worktree kept in ${folder}: ${error.message}`;
  }
}

/**
 * @returns {Promise<{ note: string | null }>}
 * @throws {PromotionFailure} red check or error while setting up the worktree
 */
export async function verifyCandidate({
  repoRoot, execution, head, tree, check, tempFolder, log, partIds,
  timeoutMs = CHECK_TIMEOUT_MS, signal, runCheck = runCheckDefault, git = runGit,
}) {
  const part = checkWorktreeId(partIds);
  const candidate = (await git([...SOUL_AGENTS_IDENTITY, "commit-tree", tree, "-p", head, "-m", `promotion candidate of ${execution}`], { cwd: repoRoot })).trim();
  let folder = null;
  let branch = null;
  try {
    const attempt = await firstFreeAttempt({ repoRoot, execution, part, tempFolder });
    ({ folder, branch } = await createWorktree({ repoRoot, execution, part, tempFolder, attempt, base: candidate }));
    const result = await runCheck({ command: check, cwd: folder, log, timeoutMs, signal });
    if (result.aborted || result.code !== 0 || result.timedOut) {
      throw new PromotionFailure(`${describeCheckFailure(result, log, timeoutMs)}; check worktree kept in ${folder}`, { interrupted: result.aborted === true });
    }
  } catch (error) {
    if (error instanceof PromotionFailure) throw error;
    throw new PromotionFailure(`could not run the candidate's check${folder ? ` (worktree at ${folder})` : ""}: ${error.message}`, { cause: error });
  }
  return { note: await removeCheckWorktree({ repoRoot, folder, branch, candidate, git }) };
}
