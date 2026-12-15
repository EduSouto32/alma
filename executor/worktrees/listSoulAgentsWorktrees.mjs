// Lists only the repository's worktrees whose branch belongs to the executor (prefix soul-agents/).
import { runGit } from "./runGit.mjs";
import { readWorktrees } from "./readWorktrees.mjs";
import { BRANCH_PREFIX } from "./branchPrefix.mjs";

export async function listSoulAgentsWorktrees({ raizDoRepo, git = runGit }) {
  const output = await git(["worktree", "list", "--porcelain"], { cwd: raizDoRepo });
  return readWorktrees(output).filter((worktree) => worktree.branch?.startsWith(BRANCH_PREFIX));
}
