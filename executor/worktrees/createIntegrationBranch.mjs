// Cria a branch de integração da execução, a partir do SHA da base. As partes são juntadas nela, nunca na base.
import { WorktreeError } from "./worktreeError.mjs";
import { runGit } from "./runGit.mjs";
import { integrationBranchName } from "./integrationBranchName.mjs";
import { resolveBase } from "./resolveBase.mjs";

/** @returns {Promise<{ branch: string, sha: string }>} */
export async function createIntegrationBranch({ raizDoRepo, execucao, base = "HEAD", git = runGit }) {
  const branch = integrationBranchName(execucao);
  const existente = await git(["branch", "--list", branch], { cwd: raizDoRepo });
  if (existente.trim() !== "") throw new WorktreeError(`a branch ${branch} já existe`);
  const sha = await resolveBase({ raizDoRepo, base, git });
  await git(["branch", branch, sha], { cwd: raizDoRepo });
  return { branch, sha };
}
