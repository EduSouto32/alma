// Resolves the base (branch, tag or commit) to the commit's SHA; a base such as "--detach" never reaches git as an option.
import { WorktreeError } from "./worktreeError.mjs";
import { GitError } from "./gitError.mjs";
import { runGit } from "./runGit.mjs";

export async function resolveBase({ raizDoRepo, base, git = runGit }) {
  if (typeof base !== "string" || base.trim() === "") throw new WorktreeError("provide the base (e.g.: main)");
  try {
    return (await git(["rev-parse", "--verify", "--end-of-options", `${base}^{commit}`], { cwd: raizDoRepo })).trim();
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    throw new WorktreeError(`the base ${JSON.stringify(base)} is not a commit of the repository (${error.message})`);
  }
}
