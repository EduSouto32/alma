import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";
import { commitInOwnerTree } from "./commitInOwnerTree.mjs";
import { PromotionFailure } from "./promotionFailure.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";

let repo;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.limpar());
const git = (...args) => runGit(args, { cwd: repo.raiz });

async function treeWithFile(name) {
  const head = (await git("rev-parse", "HEAD")).trim();
  await git("checkout", "-q", "--detach");
  await writeFile(path.join(repo.raiz, name), "x\n");
  await git("add", name);
  await git("commit", "-q", "-m", name);
  const tree = (await git("rev-parse", "HEAD^{tree}")).trim();
  await git("checkout", "-q", "main");
  return { head, arvore: tree };
}

test("refuses without touching anything when HEAD is no longer the checked one", async () => {
  const { arvore } = await treeWithFile("um.txt");
  const previous = (await git("rev-parse", "HEAD")).trim();
  await assert.rejects(
    commitInOwnerTree({
      raizDoRepo: repo.raiz, branch: "main", headConferido: "0".repeat(40), arvore, arquivoDaMensagem: path.join(repo.raiz, "..", "m.txt"), log: path.join(repo.raiz, "..", "c.log"), execucao: "e",
    }),
    (error) => error instanceof PromotionRejection && /changed from/.test(error.message),
  );
  assert.equal((await git("rev-parse", "HEAD")).trim(), previous);
  assert.equal(await git("status", "--porcelain"), "");
});

test("a failed git commit is undone even without a hook (git that never started becomes an explicit failure)", async () => {
  const { head, arvore } = await treeWithFile("dois.txt");
  const runOwnerGit = async () => { throw new Error("no git"); };
  const error = await commitInOwnerTree({
    raizDoRepo: repo.raiz, branch: "main", headConferido: head, arvore, arquivoDaMensagem: "m", log: "c", execucao: "e", runOwnerGit,
  }).then(() => null, (e) => e);
  assert.ok(error instanceof PromotionFailure);
  assert.match(error.message, /could not run: no git; the tree went back to/);
  assert.match(error.stash, /^[0-9a-f]{40}$/);
  assert.equal(await git("status", "--porcelain"), "");
  assert.equal((await git("rev-parse", "HEAD")).trim(), head);
});

test("past the deadline, the commit is stopped and undone", async () => {
  const { head, arvore } = await treeWithFile("tres.txt");
  const runOwnerGit = async () => ({ codigo: null, prazoEsgotado: true });
  const error = await commitInOwnerTree({
    raizDoRepo: repo.raiz, branch: "main", headConferido: head, arvore, arquivoDaMensagem: "m", log: "c", execucao: "e", runOwnerGit,
  }).then(() => null, (e) => e);
  assert.ok(error instanceof PromotionFailure);
  assert.match(error.message, /went past the deadline/);
  assert.equal(await git("status", "--porcelain"), "");
});
