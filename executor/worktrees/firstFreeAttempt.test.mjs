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
after(() => repo.limpar());

const data = (execucao) => ({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao, parte: "parte-a" });

test("with nothing on disk, returns the requested attempt (1 by default)", async () => {
  const execucao = `exec-${++n}`;
  assert.equal(await firstFreeAttempt(data(execucao)), 1);
  assert.equal(await firstFreeAttempt({ ...data(execucao), aPartirDe: 3 }), 3);
});

test("skips an attempt with a worktree and with a branch, even without a record", async () => {
  const execucao = `exec-${++n}`;
  await createWorktree({ ...data(execucao), tentativa: 1 });
  assert.equal(await firstFreeAttempt(data(execucao)), 2);
  await runGit(["branch", `soul-agents/${execucao}/parte-a.2`], { cwd: repo.raiz });
  assert.equal(await firstFreeAttempt(data(execucao)), 3);
  await mkdir(path.join(path.dirname(repo.raiz), "repo.worktrees", execucao, "parte-a.3"), { recursive: true });
  assert.equal(await firstFreeAttempt(data(execucao)), 4);
});

test("starts at aPartirDe and only looks forward from there", async () => {
  const execucao = `exec-${++n}`;
  await createWorktree({ ...data(execucao), tentativa: 1 });
  assert.equal(await firstFreeAttempt({ ...data(execucao), aPartirDe: 2 }), 2);
});
