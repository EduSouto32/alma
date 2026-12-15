import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";
import { undoPromotion } from "./undoPromotion.mjs";

let repo;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.clean());
const git = (...args) => runGit(args, { cwd: repo.root });

test("with HEAD in place, saves the state in a stash and goes back to HEAD", async () => {
  const head = (await git("rev-parse", "HEAD")).trim();
  await writeFile(path.join(repo.root, "new.txt"), "x\n");
  await git("add", "new.txt");
  const { undone, stash } = await undoPromotion({ repoRoot: repo.root, checkedHead: head, stashMessage: "test" });
  assert.equal(undone, true);
  assert.equal((await git("show", `${stash}:new.txt`)), "x\n");
  assert.equal(await git("status", "--porcelain"), "");
  assert.equal((await git("rev-parse", "HEAD")).trim(), head);
});

test("with nothing to save, creates no stash and still goes back to HEAD", async () => {
  const head = (await git("rev-parse", "HEAD")).trim();
  const { undone, stash } = await undoPromotion({ repoRoot: repo.root, checkedHead: head, stashMessage: "test" });
  assert.deepEqual({ undone, stash }, { undone: true, stash: null });
});

test("if HEAD moved, undoes nothing and warns", async () => {
  const previous = (await git("rev-parse", "HEAD")).trim();
  await writeFile(path.join(repo.root, "b.txt"), "b\n");
  await git("add", "b.txt");
  await git("commit", "-q", "-m", "changed");
  await writeFile(path.join(repo.root, "loose.txt"), "mine\n");
  await git("add", "loose.txt");
  const { undone, note } = await undoPromotion({ repoRoot: repo.root, checkedHead: previous, stashMessage: "test" });
  assert.equal(undone, false);
  assert.match(note, /HEAD moved from/);
  assert.match(await git("status", "--porcelain"), /A  loose\.txt/, "the owner's work is still there");
});
