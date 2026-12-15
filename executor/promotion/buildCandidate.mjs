// The promotion candidate: the merge tree of HEAD with the integration, without touching the owner's tree.
import { MergeConflictError } from "../worktrees/mergeConflictError.mjs";
import { runGit } from "../worktrees/runGit.mjs";
import { merge } from "../worktrees/merge.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";

const readTree = async (git, repoRoot, commit) => (await git(["rev-parse", "--verify", `${commit}^{tree}`], { cwd: repoRoot })).trim();

/**
 * @returns {Promise<{ tree: string, headTree: string, integrationTree: string }>}
 * @throws {PromotionRejection} with the conflicting files
 */
export async function buildCandidate({ repoRoot, branch, head, integrationBranch, integrationSha, git = runGit }) {
  let tree;
  try {
    tree = await merge(git, { repoRoot, integration: head, part: integrationSha, partBranch: integrationBranch, integrationBranch: branch });
  } catch (error) {
    if (error instanceof MergeConflictError) {
      throw new PromotionRejection(`${integrationBranch} conflicts with ${branch} in: ${error.files.join(", ")}`, { cause: error });
    }
    throw error;
  }
  return { tree, headTree: await readTree(git, repoRoot, head), integrationTree: await readTree(git, repoRoot, integrationSha) };
}
