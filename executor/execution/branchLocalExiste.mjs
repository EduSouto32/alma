// Se a branch local existe. "Não existe" (show-ref sai com 1) é resposta; qualquer outra falha do git sobe.
import { ErroDoGit } from "../worktrees/erroDoGit.mjs";
import { executarGit } from "../worktrees/executarGit.mjs";

const SAIDA_DE_REF_AUSENTE = 1;

/**
 * @param {{ raizDoRepo: string, branch: string, git?: typeof executarGit }} dados
 * @returns {Promise<boolean>}
 * @throws {ErroDoGit} o git falhou por outro motivo que não a branch ausente
 */
export async function branchLocalExiste({ raizDoRepo, branch, git = executarGit }) {
  try {
    await git(["show-ref", "--verify", "--quiet", `refs/heads/${branch}`], { cwd: raizDoRepo });
    return true;
  } catch (erro) {
    if (erro instanceof ErroDoGit && erro.cause?.code === SAIDA_DE_REF_AUSENTE) return false;
    throw erro;
  }
}
