// Creates a part's own worktree, on a new branch soul-agents/<execution>/<part>, from the base's SHA.
import { existsSync } from "node:fs";
import { WorktreeError } from "./worktreeError.mjs";
import { runGit, LONG_TIMEOUT_MS } from "./runGit.mjs";
import { worktreeLocation } from "./worktreeLocation.mjs";
import { resolveBase } from "./resolveBase.mjs";

export async function createWorktree({ repoRoot, execution, part, tempFolder, attempt, base = "HEAD", git = runGit }) {
  const { folder, branch } = worktreeLocation({ repoRoot, execution, part, tempFolder, attempt });
  if (existsSync(folder)) throw new WorktreeError(`the folder ${folder} already exists`);
  const existing = await git(["branch", "--list", branch], { cwd: repoRoot });
  if (existing.trim() !== "") throw new WorktreeError(`branch ${branch} already exists`);
  const sha = await resolveBase({ repoRoot, base, git });
  await git(["worktree", "add", "-b", branch, folder, sha], { cwd: repoRoot, timeoutMs: LONG_TIMEOUT_MS });
  return { folder, branch };
}
