import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";
import { undoPromotion } from "./undoPromotion.mjs";

let repo;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.limpar());
const git = (...args) => runGit(args, { cwd: repo.raiz });

test("with HEAD in place, saves the state in a stash and goes back to HEAD", async () => {
  const head = (await git("rev-parse", "HEAD")).trim();
  await writeFile(path.join(repo.raiz, "novo.txt"), "x\n");
  await git("add", "novo.txt");
  const { desfeito, stash } = await undoPromotion({ raizDoRepo: repo.raiz, headConferido: head, mensagemDoStash: "teste" });
  assert.equal(desfeito, true);
  assert.equal((await git("show", `${stash}:novo.txt`)), "x\n");
  assert.equal(await git("status", "--porcelain"), "");
  assert.equal((await git("rev-parse", "HEAD")).trim(), head);
});

test("with nothing to save, creates no stash and still goes back to HEAD", async () => {
  const head = (await git("rev-parse", "HEAD")).trim();
  const { desfeito, stash } = await undoPromotion({ raizDoRepo: repo.raiz, headConferido: head, mensagemDoStash: "teste" });
  assert.deepEqual({ desfeito, stash }, { desfeito: true, stash: null });
});

test("if HEAD moved, undoes nothing and warns", async () => {
  const previous = (await git("rev-parse", "HEAD")).trim();
  await writeFile(path.join(repo.raiz, "b.txt"), "b\n");
  await git("add", "b.txt");
  await git("commit", "-q", "-m", "changed");
  await writeFile(path.join(repo.raiz, "solto.txt"), "meu\n");
  await git("add", "solto.txt");
  const { desfeito, nota } = await undoPromotion({ raizDoRepo: repo.raiz, headConferido: previous, mensagemDoStash: "teste" });
  assert.equal(desfeito, false);
  assert.match(nota, /HEAD moved from/);
  assert.match(await git("status", "--porcelain"), /A  solto\.txt/, "the owner's work is still there");
});
