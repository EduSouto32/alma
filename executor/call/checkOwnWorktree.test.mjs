import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { checkOwnWorktree } from "./checkOwnWorktree.mjs";
import { CallError } from "./callError.mjs";

test("refuses the main checkout and accepts a worktree of it, with real git", async () => {
  const base = await mkdtemp(path.join(tmpdir(), "soul-agents-chamada-teste-"));
  try {
    const mainCheckout = path.join(base, "principal");
    const worktree = path.join(base, "parte");
    await runGit(["init", "-q", mainCheckout], { cwd: base });
    await runGit(["-c", "user.name=a", "-c", "user.email=a@a", "commit", "-q", "--allow-empty", "-m", "x"], { cwd: mainCheckout });
    await runGit(["worktree", "add", "-q", worktree], { cwd: mainCheckout });
    await assert.rejects(checkOwnWorktree(mainCheckout), CallError);
    await checkOwnWorktree(worktree);
  } finally {
    await rm(base, { recursive: true, force: true, maxRetries: 5 });
  }
});
