import assert from "node:assert/strict";
import { test } from "node:test";
import { readWorktrees } from "./readWorktrees.mjs";

test("reads the main worktree, one with a branch, a detached one and a bare one", () => {
  const text = [
    "worktree /r/repo", "HEAD aaa", "branch refs/heads/main", "",
    "worktree /r/repo.worktrees/e/p", "HEAD bbb", "branch refs/heads/soul-agents/e/p", "",
    "worktree /r/loose", "HEAD ccc", "detached", "",
    "worktree /r/bare.git", "bare", "", "",
  ].join("\n");
  assert.deepEqual(readWorktrees(text), [
    { folder: "/r/repo", head: "aaa", branch: "main", detached: false, bare: false },
    { folder: "/r/repo.worktrees/e/p", head: "bbb", branch: "soul-agents/e/p", detached: false, bare: false },
    { folder: "/r/loose", head: "ccc", branch: null, detached: true, bare: false },
    { folder: "/r/bare.git", head: null, branch: null, detached: false, bare: true },
  ]);
});

test("accepts CRLF line endings and empty text", () => {
  assert.deepEqual(readWorktrees("worktree C:/r\r\nHEAD a\r\nbranch refs/heads/x\r\n"), [
    { folder: "C:/r", head: "a", branch: "x", detached: false, bare: false },
  ]);
  assert.deepEqual(readWorktrees(""), []);
});
