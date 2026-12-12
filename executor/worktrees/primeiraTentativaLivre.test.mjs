import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { criarWorktree } from "./criarWorktree.mjs";
import { executarGit } from "./executarGit.mjs";
import { primeiraTentativaLivre } from "./primeiraTentativaLivre.mjs";
import { criarRepositorioParaTeste } from "./repositorioParaTeste.mjs";

let repo;
let n = 0;
before(async () => { repo = await criarRepositorioParaTeste(); });
after(() => repo.limpar());

const dados = (execucao) => ({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao, parte: "parte-a" });

test("sem nada no disco, devolve a tentativa pedida (1 por padrão)", async () => {
  const execucao = `exec-${++n}`;
  assert.equal(await primeiraTentativaLivre(dados(execucao)), 1);
  assert.equal(await primeiraTentativaLivre({ ...dados(execucao), aPartirDe: 3 }), 3);
});

test("pula tentativa com worktree e com branch, mesmo sem registro", async () => {
  const execucao = `exec-${++n}`;
  await criarWorktree({ ...dados(execucao), tentativa: 1 });
  assert.equal(await primeiraTentativaLivre(dados(execucao)), 2);
  await executarGit(["branch", `alma/${execucao}/parte-a.2`], { cwd: repo.raiz });
  assert.equal(await primeiraTentativaLivre(dados(execucao)), 3);
  await mkdir(path.join(path.dirname(repo.raiz), "repo.worktrees", execucao, "parte-a.3"), { recursive: true });
  assert.equal(await primeiraTentativaLivre(dados(execucao)), 4);
});

test("começa em aPartirDe e só olha dali para a frente", async () => {
  const execucao = `exec-${++n}`;
  await criarWorktree({ ...dados(execucao), tentativa: 1 });
  assert.equal(await primeiraTentativaLivre({ ...dados(execucao), aPartirDe: 2 }), 2);
});
