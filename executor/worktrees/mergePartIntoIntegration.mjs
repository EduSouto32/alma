// Merges the part's branch into the integration branch without checkout: merge-tree, commit-tree and update-ref with the old value.
import { BranchOutsideRecordError } from "./branchOutsideRecordError.mjs";
import { WorktreeError } from "./worktreeError.mjs";
import { GitError } from "./gitError.mjs";
import { runGit } from "./runGit.mjs";
import { SOUL_AGENTS_IDENTITY } from "./soulAgentsIdentity.mjs";
import { merge } from "./merge.mjs";

export const RETRY_LIMIT = 16;
const MAX_WAIT_IN_MS = 40;

/** Short random wait (grows with the attempt, capped) so concurrent joins do not collide together again. */
const waitWithJitter = (attempt) => new Promise((resolve) => {
  setTimeout(resolve, Math.random() * Math.min(MAX_WAIT_IN_MS, 2 * attempt));
});

async function readBranch(git, repoRoot, branch, role) {
  try {
    return (await git(["rev-parse", "--verify", "--end-of-options", `refs/heads/${branch}^{commit}`], { cwd: repoRoot })).trim();
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    throw new WorktreeError(`the ${role} branch ${branch} does not exist`);
  }
}

async function isAlreadyMerged(git, repoRoot, partSha, integrationSha) {
  try {
    await git(["merge-base", "--is-ancestor", partSha, integrationSha], { cwd: repoRoot });
    return true;
  } catch (error) {
    if (error instanceof GitError && error.cause?.code === 1) return false;
    throw error;
  }
}

/**
 * With `partSha`, merges exactly that commit (the one that was recorded and checked) and refuses if the branch is not at it.
 * @param {{ repoRoot: string, integrationBranch: string, partBranch: string, partSha?: string, message: string,
 *           attemptLimit?: number, git?: typeof runGit, wait?: (attempt: number) => Promise<void> }} data
 * @returns {Promise<{ merged: false } | { merged: true, sha: string }>}
 * @throws {MergeConflictError}
 * @throws {BranchOutsideRecordError}
 */
export async function mergePartIntoIntegration({ repoRoot, integrationBranch, partBranch, partSha, message, attemptLimit = RETRY_LIMIT, git = runGit, wait = waitWithJitter }) {
  if (typeof message !== "string" || message.trim() === "") throw new WorktreeError("provide the merge message");
  let lastError;
  for (let attempt = 1; attempt <= attemptLimit; attempt++) {
    const integration = await readBranch(git, repoRoot, integrationBranch, "integration");
    const branchSha = await readBranch(git, repoRoot, partBranch, "part");
    if (partSha !== undefined && branchSha !== partSha) {
      throw new BranchOutsideRecordError({ partBranch, recorded: partSha, current: branchSha });
    }
    const part = branchSha;
    if (await isAlreadyMerged(git, repoRoot, part, integration)) return { merged: false };

    const tree = await merge(git, { repoRoot, integration, part, partBranch, integrationBranch });
    const sha = (await git([...SOUL_AGENTS_IDENTITY, "commit-tree", tree, "-p", integration, "-p", part, "-m", message], { cwd: repoRoot })).trim();
    try {
      await git(["update-ref", "-m", message, `refs/heads/${integrationBranch}`, sha, integration], { cwd: repoRoot });
      return { merged: true, sha };
    } catch (error) {
      if (!(error instanceof GitError)) throw error;
      // It is only a race if the integration did move (another part merged first); otherwise the error is different and rises at once.
      if ((await readBranch(git, repoRoot, integrationBranch, "integration")) === integration) throw error;
      lastError = error;
      await wait(attempt);
    }
  }
  throw new GitError(`the integration ${integrationBranch} did not stop changing in ${attemptLimit} attempts`, { cause: lastError });
}
