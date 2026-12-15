// Creates the execution's integration branch, from the base's SHA. The parts are merged into it, never into the base.
import { WorktreeError } from "./worktreeError.mjs";
import { runGit } from "./runGit.mjs";
import { integrationBranchName } from "./integrationBranchName.mjs";
import { resolveBase } from "./resolveBase.mjs";

/** @returns {Promise<{ branch: string, sha: string }>} */
export async function createIntegrationBranch({ repoRoot, execution, base = "HEAD", git = runGit }) {
  const branch = integrationBranchName(execution);
  const existing = await git(["branch", "--list", branch], { cwd: repoRoot });
  if (existing.trim() !== "") throw new WorktreeError(`branch ${branch} already exists`);
  const sha = await resolveBase({ repoRoot, base, git });
  await git(["branch", branch, sha], { cwd: repoRoot });
  return { branch, sha };
}
