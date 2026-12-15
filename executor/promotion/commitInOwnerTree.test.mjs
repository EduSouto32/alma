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
const git = (...argumentos) => runGit(argumentos, { cwd: repo.raiz });

async function arvoreComArquivo(nome) {
  const head = (await git("rev-parse", "HEAD")).trim();
  await git("checkout", "-q", "--detach");
  await writeFile(path.join(repo.raiz, nome), "x\n");
  await git("add", nome);
  await git("commit", "-q", "-m", nome);
  const arvore = (await git("rev-parse", "HEAD^{tree}")).trim();
  await git("checkout", "-q", "main");
  return { head, arvore };
}

test("recusa sem tocar em nada quando o HEAD já não é o conferido", async () => {
  const { arvore } = await arvoreComArquivo("um.txt");
  const antes = (await git("rev-parse", "HEAD")).trim();
  await assert.rejects(
    commitInOwnerTree({
      raizDoRepo: repo.raiz, branch: "main", headConferido: "0".repeat(40), arvore, arquivoDaMensagem: path.join(repo.raiz, "..", "m.txt"), log: path.join(repo.raiz, "..", "c.log"), execucao: "e",
    }),
    (erro) => erro instanceof PromotionRejection && /mudou de/.test(erro.message),
  );
  assert.equal((await git("rev-parse", "HEAD")).trim(), antes);
  assert.equal(await git("status", "--porcelain"), "");
});

test("falha do git commit desfaz mesmo sem hook (git que não nasceu vira falha explícita)", async () => {
  const { head, arvore } = await arvoreComArquivo("dois.txt");
  const runOwnerGit = async () => { throw new Error("sem git"); };
  const erro = await commitInOwnerTree({
    raizDoRepo: repo.raiz, branch: "main", headConferido: head, arvore, arquivoDaMensagem: "m", log: "c", execucao: "e", runOwnerGit,
  }).then(() => null, (e) => e);
  assert.ok(erro instanceof PromotionFailure);
  assert.match(erro.message, /não pôde rodar: sem git; a árvore voltou para/);
  assert.match(erro.stash, /^[0-9a-f]{40}$/);
  assert.equal(await git("status", "--porcelain"), "");
  assert.equal((await git("rev-parse", "HEAD")).trim(), head);
});

test("passado o prazo, o commit é encerrado e desfeito", async () => {
  const { head, arvore } = await arvoreComArquivo("tres.txt");
  const runOwnerGit = async () => ({ codigo: null, prazoEsgotado: true });
  const erro = await commitInOwnerTree({
    raizDoRepo: repo.raiz, branch: "main", headConferido: head, arvore, arquivoDaMensagem: "m", log: "c", execucao: "e", runOwnerGit,
  }).then(() => null, (e) => e);
  assert.ok(erro instanceof PromotionFailure);
  assert.match(erro.message, /passou do prazo/);
  assert.equal(await git("status", "--porcelain"), "");
});
