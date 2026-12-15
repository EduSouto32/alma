import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { WorktreeError } from "./worktreeError.mjs";
import { worktreeLocation } from "./worktreeLocation.mjs";

const base = path.resolve("/projetos/meu-repo");
const input = { raizDoRepo: base, execucao: "exec-1", parte: "parte-a", pastaTemporaria: path.resolve("/tmp-falso") };

test("the folder sits next to the repo, at <repo>.worktrees/<execucao>/<parte>, and the branch is soul-agents/<execucao>/<parte>", () => {
  const { pasta, branch } = worktreeLocation(input);
  assert.equal(pasta, path.join(path.dirname(base), "meu-repo.worktrees", "exec-1", "parte-a"));
  assert.equal(branch, "soul-agents/exec-1/parte-a");
});

test("refuses ids outside ^[a-z0-9][a-z0-9-]*$ saying which field it is", () => {
  const invalid = ["", "-a", "A", "a_b", "a/b", "a b", "..", "a.b", 3, null, undefined];
  for (const value of invalid) {
    assert.throws(() => worktreeLocation({ ...input, execucao: value }), (e) => e instanceof WorktreeError && /execucao is invalid/.test(e.message));
    assert.throws(() => worktreeLocation({ ...input, parte: value }), (e) => e instanceof WorktreeError && /parte is invalid/.test(e.message));
  }
});

test("accepts ids with digits and a hyphen in the middle and at the end", () => {
  assert.equal(worktreeLocation({ ...input, parte: "0a-b-" }).branch, "soul-agents/exec-1/0a-b-");
});

test("refuses a pastaTemporaria that is not text or is empty", () => {
  for (const pastaTemporaria of ["", "   ", null, undefined, 3]) {
    assert.throws(() => worktreeLocation({ ...input, pastaTemporaria }), (e) => e instanceof WorktreeError && /invalid pastaTemporaria/.test(e.message));
  }
});

test("refuses a folder inside the temp folder", () => {
  const pastaTemporaria = path.dirname(base);
  assert.throws(() => worktreeLocation({ ...input, pastaTemporaria }), /temp folder/);
  assert.throws(() => worktreeLocation({ ...input, pastaTemporaria: path.resolve("/") }), /temp folder/);
});

test("accepts a temp folder next to it with a similar name", () => {
  const pastaTemporaria = path.join(path.dirname(base), "meu-repo.worktrees-x");
  assert.doesNotThrow(() => worktreeLocation({ ...input, pastaTemporaria }));
});

test("on Windows compares without case", { skip: process.platform !== "win32" }, () => {
  const pastaTemporaria = path.dirname(base).toUpperCase();
  assert.throws(() => worktreeLocation({ ...input, pastaTemporaria }), /temp folder/);
});

test("attempt 1 (default or explicit) keeps the names; from 2 onward the folder and branch get .<n>", () => {
  const first = worktreeLocation(input);
  assert.deepEqual(worktreeLocation({ ...input, tentativa: 1 }), first);
  const second = worktreeLocation({ ...input, tentativa: 2 });
  assert.equal(second.pasta, `${first.pasta}.2`);
  assert.equal(second.branch, "soul-agents/exec-1/parte-a.2");
  assert.equal(worktreeLocation({ ...input, tentativa: 12 }).branch, "soul-agents/exec-1/parte-a.12");
});

test("refuses an attempt that is not an integer starting at 1", () => {
  for (const tentativa of [0, -1, 1.5, "2", null, NaN]) {
    assert.throws(() => worktreeLocation({ ...input, tentativa }), (e) => e instanceof WorktreeError && /invalid attempt/.test(e.message));
  }
});

test("an attempt of one part never collides with another part (the '.' does not exist in ids)", () => {
  assert.notEqual(worktreeLocation({ ...input, parte: "parte-a", tentativa: 2 }).branch, worktreeLocation({ ...input, parte: "parte-a-2" }).branch);
});
