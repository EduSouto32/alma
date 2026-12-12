// Lista só os worktrees do repositório cuja branch é do executor (prefixo alma/).
import { executarGit } from "./executarGit.mjs";
import { lerWorktrees } from "./lerWorktrees.mjs";
import { PREFIXO_DA_BRANCH } from "./prefixoDaBranch.mjs";

export async function listarWorktreesDaAlma({ raizDoRepo, git = executarGit }) {
  const saida = await git(["worktree", "list", "--porcelain"], { cwd: raizDoRepo });
  return lerWorktrees(saida).filter((worktree) => worktree.branch?.startsWith(PREFIXO_DA_BRANCH));
}
