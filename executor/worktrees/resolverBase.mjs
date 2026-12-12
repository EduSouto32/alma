// Resolve a base (branch, tag ou commit) para o SHA do commit; uma base como "--detach" nunca chega ao git como opção.
import { ErroDeWorktree } from "./erroDeWorktree.mjs";
import { ErroDoGit } from "./erroDoGit.mjs";
import { executarGit } from "./executarGit.mjs";

export async function resolverBase({ raizDoRepo, base, git = executarGit }) {
  if (typeof base !== "string" || base.trim() === "") throw new ErroDeWorktree("informe a base (ex.: main)");
  try {
    return (await git(["rev-parse", "--verify", "--end-of-options", `${base}^{commit}`], { cwd: raizDoRepo })).trim();
  } catch (erro) {
    if (!(erro instanceof ErroDoGit)) throw erro;
    throw new ErroDeWorktree(`a base ${JSON.stringify(base)} não é um commit do repositório (${erro.message})`);
  }
}
