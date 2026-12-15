// Lista só os worktrees do repositório cuja branch é do executor (prefixo soul-agents/).
import { runGit } from "./runGit.mjs";
import { readWorktrees } from "./readWorktrees.mjs";
import { BRANCH_PREFIX } from "./branchPrefix.mjs";

export async function listSoulAgentsWorktrees({ raizDoRepo, git = runGit }) {
  const saida = await git(["worktree", "list", "--porcelain"], { cwd: raizDoRepo });
  return readWorktrees(saida).filter((worktree) => worktree.branch?.startsWith(BRANCH_PREFIX));
}
