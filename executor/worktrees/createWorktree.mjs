// Cria o worktree próprio de uma parte, numa branch nova soul-agents/<execucao>/<parte>, a partir do SHA da base.
import { existsSync } from "node:fs";
import { WorktreeError } from "./worktreeError.mjs";
import { runGit, LONG_TIMEOUT_MS } from "./runGit.mjs";
import { worktreeLocation } from "./worktreeLocation.mjs";
import { resolveBase } from "./resolveBase.mjs";

export async function createWorktree({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa, base = "HEAD", git = runGit }) {
  const { pasta, branch } = worktreeLocation({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa });
  if (existsSync(pasta)) throw new WorktreeError(`a pasta ${pasta} já existe`);
  const existente = await git(["branch", "--list", branch], { cwd: raizDoRepo });
  if (existente.trim() !== "") throw new WorktreeError(`a branch ${branch} já existe`);
  const sha = await resolveBase({ raizDoRepo, base, git });
  await git(["worktree", "add", "-b", branch, pasta, sha], { cwd: raizDoRepo, prazoEmMs: LONG_TIMEOUT_MS });
  return { pasta, branch };
}
