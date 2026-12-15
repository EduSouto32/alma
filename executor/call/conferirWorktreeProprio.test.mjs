import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { executarGit } from "../worktrees/executarGit.mjs";
import { conferirWorktreeProprio } from "./conferirWorktreeProprio.mjs";
import { ErroDeChamada } from "./erroDeChamada.mjs";

test("recusa o checkout principal e aceita um worktree dele, com git de verdade", async () => {
  const base = await mkdtemp(path.join(tmpdir(), "alma-chamada-teste-"));
  try {
    const principal = path.join(base, "principal");
    const worktree = path.join(base, "parte");
    await executarGit(["init", "-q", principal], { cwd: base });
    await executarGit(["-c", "user.name=a", "-c", "user.email=a@a", "commit", "-q", "--allow-empty", "-m", "x"], { cwd: principal });
    await executarGit(["worktree", "add", "-q", worktree], { cwd: principal });
    await assert.rejects(conferirWorktreeProprio(principal), ErroDeChamada);
    await conferirWorktreeProprio(worktree);
  } finally {
    await rm(base, { recursive: true, force: true, maxRetries: 5 });
  }
});
