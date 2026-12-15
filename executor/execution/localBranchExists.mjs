// Se a branch local existe. "Não existe" (show-ref sai com 1) é resposta; qualquer outra falha do git sobe.
import { GitError } from "../worktrees/gitError.mjs";
import { runGit } from "../worktrees/runGit.mjs";

const SAIDA_DE_REF_AUSENTE = 1;

/**
 * @param {{ raizDoRepo: string, branch: string, git?: typeof runGit }} dados
 * @returns {Promise<boolean>}
 * @throws {GitError} o git falhou por outro motivo que não a branch ausente
 */
export async function localBranchExists({ raizDoRepo, branch, git = runGit }) {
  try {
    await git(["show-ref", "--verify", "--quiet", `refs/heads/${branch}`], { cwd: raizDoRepo });
    return true;
  } catch (erro) {
    if (erro instanceof GitError && erro.cause?.code === SAIDA_DE_REF_AUSENTE) return false;
    throw erro;
  }
}
