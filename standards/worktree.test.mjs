import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { isWorktree } from "./worktree.mjs";

const root = mkdtempSync(join(tmpdir(), "soul-agents-worktree-"));
after(() => rmSync(root, { recursive: true, force: true }));

function folder(name) {
  const path = join(root, name);
  mkdirSync(path);
  return path;
}

test("the main repository folder, with a real .git, is not a worktree", () => {
  const main = folder("principal");
  mkdirSync(join(main, ".git"));
  assert.equal(isWorktree(main), false);
});

test("a worktree, with .git as a file, is recognized", () => {
  const worktree = folder("worktree");
  writeFileSync(join(worktree, ".git"), "gitdir: C:/soul-agents/.git/worktrees/x\n");
  assert.equal(isWorktree(worktree), true);
});

test("a folder without .git (soul-agents downloaded as a zip) is not a worktree", () => {
  assert.equal(isWorktree(folder("zip")), false);
});
