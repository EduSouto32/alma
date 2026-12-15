// Creates a part's own worktree, on a new branch soul-agents/<execucao>/<parte>, from the base's SHA.
import { existsSync } from "node:fs";
import { WorktreeError } from "./worktreeError.mjs";
import { runGit, LONG_TIMEOUT_MS } from "./runGit.mjs";
import { worktreeLocation } from "./worktreeLocation.mjs";
import { resolveBase } from "./resolveBase.mjs";

export async function createWorktree({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa, base = "HEAD", git = runGit }) {
  const { pasta, branch } = worktreeLocation({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa });
  if (existsSync(pasta)) throw new WorktreeError(`the folder ${pasta} already exists`);
  const existing = await git(["branch", "--list", branch], { cwd: raizDoRepo });
  if (existing.trim() !== "") throw new WorktreeError(`branch ${branch} already exists`);
  const sha = await resolveBase({ raizDoRepo, base, git });
  await git(["worktree", "add", "-b", branch, pasta, sha], { cwd: raizDoRepo, prazoEmMs: LONG_TIMEOUT_MS });
  return { pasta, branch };
}
