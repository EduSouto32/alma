import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { checkOwnWorktree } from "./checkOwnWorktree.mjs";
import { CallError } from "./callError.mjs";

test("recusa o checkout principal e aceita um worktree dele, com git de verdade", async () => {
  const base = await mkdtemp(path.join(tmpdir(), "soul-agents-chamada-teste-"));
  try {
    const principal = path.join(base, "principal");
    const worktree = path.join(base, "parte");
    await runGit(["init", "-q", principal], { cwd: base });
    await runGit(["-c", "user.name=a", "-c", "user.email=a@a", "commit", "-q", "--allow-empty", "-m", "x"], { cwd: principal });
    await runGit(["worktree", "add", "-q", worktree], { cwd: principal });
    await assert.rejects(checkOwnWorktree(principal), CallError);
    await checkOwnWorktree(worktree);
  } finally {
    await rm(base, { recursive: true, force: true, maxRetries: 5 });
  }
});
