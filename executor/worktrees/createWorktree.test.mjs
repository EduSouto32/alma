import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { createWorktree } from "./createWorktree.mjs";
import { WorktreeError } from "./worktreeError.mjs";
import { runGit } from "./runGit.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

let repo;
let n = 0;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.clean());

const data = (execution, part = "part-a") => ({ repoRoot: repo.root, tempFolder: repo.tempFolder, execution, part });
const git = (cwd, ...args) => runGit(args, { cwd });

test("creates the worktree in the contract's folder and branch", async () => {
  const execution = `exec-${++n}`;
  const { folder, branch } = await createWorktree(data(execution));
  assert.equal(branch, `soul-agents/${execution}/part-a`);
  assert.equal(folder, path.join(path.dirname(repo.root), "repo.worktrees", execution, "part-a"));
  assert.equal(existsSync(path.join(folder, "a.txt")), true);
  assert.equal((await git(folder, "rev-parse", "--abbrev-ref", "HEAD")).trim(), branch);
});

test("refuses to create when the folder already exists", async () => {
  const execution = `exec-${++n}`;
  await mkdir(path.join(path.dirname(repo.root), "repo.worktrees", execution, "part-a"), { recursive: true });
  await assert.rejects(createWorktree(data(execution)), (e) => e instanceof WorktreeError && /already exists/.test(e.message));
});

test("refuses to create when the branch already exists", async () => {
  const execution = `exec-${++n}`;
  await git(repo.root, "branch", `soul-agents/${execution}/part-a`);
  await assert.rejects(createWorktree(data(execution)), (e) => e instanceof WorktreeError && /branch .* already exists/.test(e.message));
});

test("refuses to create on a second identical call", async () => {
  const execution = `exec-${++n}`;
  await createWorktree(data(execution));
  await assert.rejects(createWorktree(data(execution)), WorktreeError);
});

test("creates from a given base, using its SHA", async () => {
  const execution = `exec-${++n}`;
  await git(repo.root, "branch", "other-base");
  const { folder } = await createWorktree({ ...data(execution), base: "other-base" });
  assert.equal((await git(folder, "rev-parse", "HEAD")).trim(), (await git(repo.root, "rev-parse", "other-base")).trim());
});

test("blocks a base that looks like a git option, without creating folder or branch", async () => {
  const execution = `exec-${++n}`;
  for (const base of ["--detach", "-f", "", "does-not-exist"]) {
    await assert.rejects(createWorktree({ ...data(execution), base }), WorktreeError, base);
  }
  assert.equal(existsSync(path.join(path.dirname(repo.root), "repo.worktrees", execution)), false);
  assert.equal((await git(repo.root, "branch", "--list", `soul-agents/${execution}/part-a`)).trim(), "");
});

test("with attempt 2, creates folder and branch with the .2 suffix and leaves attempt 1's as they are", async () => {
  const execution = `exec-${++n}`;
  const first = await createWorktree(data(execution));
  const second = await createWorktree({ ...data(execution), attempt: 2 });
  assert.equal(second.branch, `soul-agents/${execution}/part-a.2`);
  assert.equal(second.folder, `${first.folder}.2`);
  assert.equal(existsSync(first.folder), true);
  assert.equal(existsSync(path.join(second.folder, "a.txt")), true);
});

test("refuses the attempt whose folder already exists, without reusing it", async () => {
  const execution = `exec-${++n}`;
  await mkdir(path.join(path.dirname(repo.root), "repo.worktrees", execution, "part-a.2"), { recursive: true });
  await assert.rejects(createWorktree({ ...data(execution), attempt: 2 }), (e) => e instanceof WorktreeError && /already exists/.test(e.message));
});
