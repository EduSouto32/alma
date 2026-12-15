// Creates the execution's integration branch, from the base's SHA. The parts are merged into it, never into the base.
import { WorktreeError } from "./worktreeError.mjs";
import { runGit } from "./runGit.mjs";
import { integrationBranchName } from "./integrationBranchName.mjs";
import { resolveBase } from "./resolveBase.mjs";

/** @returns {Promise<{ branch: string, sha: string }>} */
export async function createIntegrationBranch({ raizDoRepo, execucao, base = "HEAD", git = runGit }) {
  const branch = integrationBranchName(execucao);
  const existing = await git(["branch", "--list", branch], { cwd: raizDoRepo });
  if (existing.trim() !== "") throw new WorktreeError(`branch ${branch} already exists`);
  const sha = await resolveBase({ raizDoRepo, base, git });
  await git(["branch", branch, sha], { cwd: raizDoRepo });
  return { branch, sha };
}
