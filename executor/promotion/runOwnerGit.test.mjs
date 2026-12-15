import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";
import { runOwnerGit } from "./runOwnerGit.mjs";

let repo;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.clean());

test("writes the whole output to the log and returns the code", async () => {
  const log = path.join(repo.root, "..", "logs", "git.log");
  const ok = await runOwnerGit(["log", "-1", "--format=%s"], { cwd: repo.root, log });
  assert.deepEqual(ok, { code: 0, timedOut: false, aborted: false, confirmedDead: true });
  assert.match(await readFile(log, "utf8"), /^\$ git log -1 --format=%s\ninitial\n/);
  const error = await runOwnerGit(["rev-parse", "--verify", "does-not-exist"], { cwd: repo.root, log });
  assert.equal(error.code, 128);
});

test("a cwd that does not exist rejects instead of staying silent", async () => {
  await assert.rejects(runOwnerGit(["status"], { cwd: path.join(repo.root, "does-not-exist"), log: path.join(repo.root, "..", "x.log") }));
});
