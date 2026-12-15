// The promotion candidate: the merge tree of HEAD with the integration, without touching the owner's tree.
import { MergeConflictError } from "../worktrees/mergeConflictError.mjs";
import { runGit } from "../worktrees/runGit.mjs";
import { mesclar } from "../worktrees/merge.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";

const readTree = async (git, raizDoRepo, commit) => (await git(["rev-parse", "--verify", `${commit}^{tree}`], { cwd: raizDoRepo })).trim();

/**
 * @returns {Promise<{ arvore: string, arvoreDoHead: string, arvoreDaIntegracao: string }>}
 * @throws {PromotionRejection} with the conflicting files
 */
export async function buildCandidate({ raizDoRepo, branch, head, branchDaIntegracao, shaDaIntegracao, git = runGit }) {
  let arvore;
  try {
    arvore = await mesclar(git, { raizDoRepo, integracao: head, parte: shaDaIntegracao, branchDaParte: branchDaIntegracao, branchDaIntegracao: branch });
  } catch (error) {
    if (error instanceof MergeConflictError) {
      throw new PromotionRejection(`${branchDaIntegracao} conflicts with ${branch} in: ${error.arquivos.join(", ")}`, { cause: error });
    }
    throw error;
  }
  return { arvore, arvoreDoHead: await readTree(git, raizDoRepo, head), arvoreDaIntegracao: await readTree(git, raizDoRepo, shaDaIntegracao) };
}
