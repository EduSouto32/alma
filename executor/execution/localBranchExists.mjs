// Whether the local branch exists. "Does not exist" (show-ref exits with 1) is an answer; any other git failure propagates.
import { GitError } from "../worktrees/gitError.mjs";
import { runGit } from "../worktrees/runGit.mjs";

const MISSING_REF_EXIT = 1;

/**
 * @param {{ raizDoRepo: string, branch: string, git?: typeof runGit }} data
 * @returns {Promise<boolean>}
 * @throws {GitError} git failed for a reason other than the missing branch
 */
export async function localBranchExists({ raizDoRepo, branch, git = runGit }) {
  try {
    await git(["show-ref", "--verify", "--quiet", `refs/heads/${branch}`], { cwd: raizDoRepo });
    return true;
  } catch (error) {
    if (error instanceof GitError && error.cause?.code === MISSING_REF_EXIT) return false;
    throw error;
  }
}
