import assert from "node:assert/strict";
import { test } from "node:test";
import { readWorktrees } from "./readWorktrees.mjs";

test("reads the main worktree, one with a branch, a detached one and a bare one", () => {
  const text = [
    "worktree /r/repo", "HEAD aaa", "branch refs/heads/main", "",
    "worktree /r/repo.worktrees/e/p", "HEAD bbb", "branch refs/heads/soul-agents/e/p", "",
    "worktree /r/solto", "HEAD ccc", "detached", "",
    "worktree /r/bare.git", "bare", "", "",
  ].join("\n");
  assert.deepEqual(readWorktrees(text), [
    { pasta: "/r/repo", head: "aaa", branch: "main", destacado: false, bare: false },
    { pasta: "/r/repo.worktrees/e/p", head: "bbb", branch: "soul-agents/e/p", destacado: false, bare: false },
    { pasta: "/r/solto", head: "ccc", branch: null, destacado: true, bare: false },
    { pasta: "/r/bare.git", head: null, branch: null, destacado: false, bare: true },
  ]);
});

test("accepts CRLF line endings and empty text", () => {
  assert.deepEqual(readWorktrees("worktree C:/r\r\nHEAD a\r\nbranch refs/heads/x\r\n"), [
    { pasta: "C:/r", head: "a", branch: "x", destacado: false, bare: false },
  ]);
  assert.deepEqual(readWorktrees(""), []);
});
