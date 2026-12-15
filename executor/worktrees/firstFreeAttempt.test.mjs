import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { createWorktree } from "./createWorktree.mjs";
import { runGit } from "./runGit.mjs";
import { firstFreeAttempt } from "./firstFreeAttempt.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

let repo;
let n = 0;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.clean());

const data = (execution) => ({ repoRoot: repo.root, tempFolder: repo.tempFolder, execution, part: "part-a" });

test("with nothing on disk, returns the requested attempt (1 by default)", async () => {
  const execution = `exec-${++n}`;
  assert.equal(await firstFreeAttempt(data(execution)), 1);
  assert.equal(await firstFreeAttempt({ ...data(execution), from: 3 }), 3);
});

test("skips an attempt with a worktree and with a branch, even without a record", async () => {
  const execution = `exec-${++n}`;
  await createWorktree({ ...data(execution), attempt: 1 });
  assert.equal(await firstFreeAttempt(data(execution)), 2);
  await runGit(["branch", `soul-agents/${execution}/part-a.2`], { cwd: repo.root });
  assert.equal(await firstFreeAttempt(data(execution)), 3);
  await mkdir(path.join(path.dirname(repo.root), "repo.worktrees", execution, "part-a.3"), { recursive: true });
  assert.equal(await firstFreeAttempt(data(execution)), 4);
});

test("starts at from and only looks forward from there", async () => {
  const execution = `exec-${++n}`;
  await createWorktree({ ...data(execution), attempt: 1 });
  assert.equal(await firstFreeAttempt({ ...data(execution), from: 2 }), 2);
});
