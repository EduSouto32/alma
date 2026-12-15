import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";
import { runOwnerGit } from "./runOwnerGit.mjs";

let repo;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.limpar());

test("writes the whole output to the log and returns the code", async () => {
  const log = path.join(repo.raiz, "..", "logs", "git.log");
  const ok = await runOwnerGit(["log", "-1", "--format=%s"], { cwd: repo.raiz, log });
  assert.deepEqual(ok, { codigo: 0, prazoEsgotado: false, abortado: false, mortoConfirmado: true });
  assert.match(await readFile(log, "utf8"), /^\$ git log -1 --format=%s\ninitial\n/);
  const error = await runOwnerGit(["rev-parse", "--verify", "nao-existe"], { cwd: repo.raiz, log });
  assert.equal(error.codigo, 128);
});

test("a cwd that does not exist rejects instead of staying silent", async () => {
  await assert.rejects(runOwnerGit(["status"], { cwd: path.join(repo.raiz, "nao-existe"), log: path.join(repo.raiz, "..", "x.log") }));
});
