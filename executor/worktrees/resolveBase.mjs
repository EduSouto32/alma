// Resolve a base (branch, tag ou commit) para o SHA do commit; uma base como "--detach" nunca chega ao git como opção.
import { WorktreeError } from "./worktreeError.mjs";
import { GitError } from "./gitError.mjs";
import { runGit } from "./runGit.mjs";

export async function resolveBase({ raizDoRepo, base, git = runGit }) {
  if (typeof base !== "string" || base.trim() === "") throw new WorktreeError("informe a base (ex.: main)");
  try {
    return (await git(["rev-parse", "--verify", "--end-of-options", `${base}^{commit}`], { cwd: raizDoRepo })).trim();
  } catch (erro) {
    if (!(erro instanceof GitError)) throw erro;
    throw new WorktreeError(`a base ${JSON.stringify(base)} não é um commit do repositório (${erro.message})`);
  }
}
