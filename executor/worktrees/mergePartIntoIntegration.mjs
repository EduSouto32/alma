// Merges the part's branch into the integration branch without checkout: merge-tree, commit-tree and update-ref with the old value.
import { BranchOutsideRecordError } from "./branchOutsideRecordError.mjs";
import { WorktreeError } from "./worktreeError.mjs";
import { GitError } from "./gitError.mjs";
import { runGit } from "./runGit.mjs";
import { SOUL_AGENTS_IDENTITY } from "./soulAgentsIdentity.mjs";
import { mesclar } from "./merge.mjs";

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
 * With `shaDaParte`, merges exactly that commit (the one that was recorded and checked) and refuses if the branch is not at it.
 * @param {{ raizDoRepo: string, branchDaIntegracao: string, branchDaParte: string, shaDaParte?: string, mensagem: string,
 *           limiteDeTentativas?: number, git?: typeof runGit, esperar?: (tentativa: number) => Promise<void> }} dados
 * @returns {Promise<{ juntou: false } | { juntou: true, sha: string }>}
 * @throws {MergeConflictError}
 * @throws {BranchOutsideRecordError}
 */
export async function mergePartIntoIntegration({ raizDoRepo, branchDaIntegracao, branchDaParte, shaDaParte, mensagem, limiteDeTentativas = RETRY_LIMIT, git = runGit, esperar = waitWithJitter }) {
  if (typeof mensagem !== "string" || mensagem.trim() === "") throw new WorktreeError("provide the merge message");
  let lastError;
  for (let attempt = 1; attempt <= limiteDeTentativas; attempt++) {
    const integracao = await readBranch(git, raizDoRepo, branchDaIntegracao, "integration");
    const branchSha = await readBranch(git, raizDoRepo, branchDaParte, "part");
    if (shaDaParte !== undefined && branchSha !== shaDaParte) {
      throw new BranchOutsideRecordError({ branchDaParte, registrado: shaDaParte, atual: branchSha });
    }
    const parte = branchSha;
    if (await isAlreadyMerged(git, raizDoRepo, parte, integracao)) return { juntou: false };

    const tree = await mesclar(git, { raizDoRepo, integracao, parte, branchDaParte, branchDaIntegracao });
    const sha = (await git([...SOUL_AGENTS_IDENTITY, "commit-tree", tree, "-p", integracao, "-p", parte, "-m", mensagem], { cwd: raizDoRepo })).trim();
    try {
      await git(["update-ref", "-m", mensagem, `refs/heads/${branchDaIntegracao}`, sha, integracao], { cwd: raizDoRepo });
      return { juntou: true, sha };
    } catch (error) {
      if (!(error instanceof GitError)) throw error;
      // It is only a race if the integration did move (another part merged first); otherwise the error is different and rises at once.
      if ((await readBranch(git, raizDoRepo, branchDaIntegracao, "integration")) === integracao) throw error;
      lastError = error;
      await esperar(attempt);
    }
  }
  throw new GitError(`the integration ${branchDaIntegracao} did not stop changing in ${limiteDeTentativas} attempts`, { cause: lastError });
}
