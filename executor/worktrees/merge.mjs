// Merges two commits without checkout (merge-tree) and returns the result's tree. A conflict becomes MergeConflictError.
import { MergeConflictError } from "./mergeConflictError.mjs";
import { GitError } from "./gitError.mjs";
import { runGit } from "./runGit.mjs";

const CONFLICT_EXIT_CODE = 1;

/**
 * `branchDaParte` and `branchDaIntegracao` only name the sides in the conflict message.
 * @param {typeof runGit} git
 * @param {{ raizDoRepo: string, integracao: string, parte: string, branchDaParte: string, branchDaIntegracao: string }} dados `integracao` and `parte` are commits
 * @returns {Promise<string>} the merge's tree
 * @throws {MergeConflictError}
 */
export async function mesclar(git, { raizDoRepo, integracao, parte, branchDaParte, branchDaIntegracao }) {
  try {
    const output = await git(["merge-tree", "--write-tree", "--name-only", "--no-messages", "-z", integracao, parte], { cwd: raizDoRepo });
    return output.split("\0")[0];
  } catch (error) {
    if (!(error instanceof GitError) || error.cause?.code !== CONFLICT_EXIT_CODE) throw error;
    const [, ...files] = String(error.cause.stdout ?? "").split("\0").filter((field) => field !== "");
    throw new MergeConflictError({ branchDaParte, branchDaIntegracao, arquivos: files });
  }
}
