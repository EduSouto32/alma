// O candidato da promoção: a árvore do merge de HEAD com a integração, sem tocar na árvore do dono.
import { MergeConflictError } from "../worktrees/mergeConflictError.mjs";
import { runGit } from "../worktrees/runGit.mjs";
import { mesclar } from "../worktrees/merge.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";

const lerArvore = async (git, raizDoRepo, commit) => (await git(["rev-parse", "--verify", `${commit}^{tree}`], { cwd: raizDoRepo })).trim();

/**
 * @returns {Promise<{ arvore: string, arvoreDoHead: string, arvoreDaIntegracao: string }>}
 * @throws {PromotionRejection} com os arquivos em conflito
 */
export async function buildCandidate({ raizDoRepo, branch, head, branchDaIntegracao, shaDaIntegracao, git = runGit }) {
  let arvore;
  try {
    arvore = await mesclar(git, { raizDoRepo, integracao: head, parte: shaDaIntegracao, branchDaParte: branchDaIntegracao, branchDaIntegracao: branch });
  } catch (erro) {
    if (erro instanceof MergeConflictError) {
      throw new PromotionRejection(`${branchDaIntegracao} conflita com ${branch} em: ${erro.arquivos.join(", ")}`, { cause: erro });
    }
    throw erro;
  }
  return { arvore, arvoreDoHead: await lerArvore(git, raizDoRepo, head), arvoreDaIntegracao: await lerArvore(git, raizDoRepo, shaDaIntegracao) };
}
