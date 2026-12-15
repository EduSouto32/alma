import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";
import { runOwnerGit } from "./runOwnerGit.mjs";

let repo;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.limpar());

test("grava a saída inteira no log e devolve o código", async () => {
  const log = path.join(repo.raiz, "..", "logs", "git.log");
  const ok = await runOwnerGit(["log", "-1", "--format=%s"], { cwd: repo.raiz, log });
  assert.deepEqual(ok, { codigo: 0, prazoEsgotado: false, abortado: false, mortoConfirmado: true });
  assert.match(await readFile(log, "utf8"), /^\$ git log -1 --format=%s\ninicial\n/);
  const erro = await runOwnerGit(["rev-parse", "--verify", "nao-existe"], { cwd: repo.raiz, log });
  assert.equal(erro.codigo, 128);
});

test("cwd que não existe rejeita em vez de calar", async () => {
  await assert.rejects(runOwnerGit(["status"], { cwd: path.join(repo.raiz, "nao-existe"), log: path.join(repo.raiz, "..", "x.log") }));
});
