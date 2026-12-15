import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { WorktreeError } from "./worktreeError.mjs";
import { worktreeLocation } from "./worktreeLocation.mjs";

const base = path.resolve("/projects/my-repo");
const input = { repoRoot: base, execution: "exec-1", part: "part-a", tempFolder: path.resolve("/fake-tmp") };

test("the folder sits next to the repo, at <repo>.worktrees/<execution>/<part>, and the branch is soul-agents/<execution>/<part>", () => {
  const { folder, branch } = worktreeLocation(input);
  assert.equal(folder, path.join(path.dirname(base), "my-repo.worktrees", "exec-1", "part-a"));
  assert.equal(branch, "soul-agents/exec-1/part-a");
});

test("refuses ids outside ^[a-z0-9][a-z0-9-]*$ saying which field it is", () => {
  const invalid = ["", "-a", "A", "a_b", "a/b", "a b", "..", "a.b", 3, null, undefined];
  for (const value of invalid) {
    assert.throws(() => worktreeLocation({ ...input, execution: value }), (e) => e instanceof WorktreeError && /execution is invalid/.test(e.message));
    assert.throws(() => worktreeLocation({ ...input, part: value }), (e) => e instanceof WorktreeError && /part is invalid/.test(e.message));
  }
});

test("accepts ids with digits and a hyphen in the middle and at the end", () => {
  assert.equal(worktreeLocation({ ...input, part: "0a-b-" }).branch, "soul-agents/exec-1/0a-b-");
});

test("refuses a tempFolder that is not text or is empty", () => {
  for (const tempFolder of ["", "   ", null, undefined, 3]) {
    assert.throws(() => worktreeLocation({ ...input, tempFolder }), (e) => e instanceof WorktreeError && /invalid tempFolder/.test(e.message));
  }
});

test("refuses a folder inside the temp folder", () => {
  const tempFolder = path.dirname(base);
  assert.throws(() => worktreeLocation({ ...input, tempFolder }), /temp folder/);
  assert.throws(() => worktreeLocation({ ...input, tempFolder: path.resolve("/") }), /temp folder/);
});

test("accepts a temp folder next to it with a similar name", () => {
  const tempFolder = path.join(path.dirname(base), "my-repo.worktrees-x");
  assert.doesNotThrow(() => worktreeLocation({ ...input, tempFolder }));
});

test("on Windows compares without case", { skip: process.platform !== "win32" }, () => {
  const tempFolder = path.dirname(base).toUpperCase();
  assert.throws(() => worktreeLocation({ ...input, tempFolder }), /temp folder/);
});

test("attempt 1 (default or explicit) keeps the names; from 2 onward the folder and branch get .<n>", () => {
  const first = worktreeLocation(input);
  assert.deepEqual(worktreeLocation({ ...input, attempt: 1 }), first);
  const second = worktreeLocation({ ...input, attempt: 2 });
  assert.equal(second.folder, `${first.folder}.2`);
  assert.equal(second.branch, "soul-agents/exec-1/part-a.2");
  assert.equal(worktreeLocation({ ...input, attempt: 12 }).branch, "soul-agents/exec-1/part-a.12");
});

test("refuses an attempt that is not an integer starting at 1", () => {
  for (const attempt of [0, -1, 1.5, "2", null, NaN]) {
    assert.throws(() => worktreeLocation({ ...input, attempt }), (e) => e instanceof WorktreeError && /invalid attempt/.test(e.message));
  }
});

test("an attempt of one part never collides with another part (the '.' does not exist in ids)", () => {
  assert.notEqual(worktreeLocation({ ...input, part: "part-a", attempt: 2 }).branch, worktreeLocation({ ...input, part: "part-a-2" }).branch);
});
