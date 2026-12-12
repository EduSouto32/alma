import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { criarWorktree } from "./criarWorktree.mjs";
import { ErroDeWorktree } from "./erroDeWorktree.mjs";
import { executarGit } from "./executarGit.mjs";
import { criarRepositorioParaTeste } from "./repositorioParaTeste.mjs";

let repo;
let n = 0;
before(async () => { repo = await criarRepositorioParaTeste(); });
after(() => repo.limpar());

const dados = (execucao, parte = "parte-a") => ({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao, parte });
const git = (cwd, ...argumentos) => executarGit(argumentos, { cwd });

test("cria o worktree na pasta e na branch do contrato", async () => {
  const execucao = `exec-${++n}`;
  const { pasta, branch } = await criarWorktree(dados(execucao));
  assert.equal(branch, `alma/${execucao}/parte-a`);
  assert.equal(pasta, path.join(path.dirname(repo.raiz), "repo.worktrees", execucao, "parte-a"));
  assert.equal(existsSync(path.join(pasta, "a.txt")), true);
  assert.equal((await git(pasta, "rev-parse", "--abbrev-ref", "HEAD")).trim(), branch);
});

test("recusa criar quando a pasta já existe", async () => {
  const execucao = `exec-${++n}`;
  await mkdir(path.join(path.dirname(repo.raiz), "repo.worktrees", execucao, "parte-a"), { recursive: true });
  await assert.rejects(criarWorktree(dados(execucao)), (e) => e instanceof ErroDeWorktree && /já existe/.test(e.message));
});

test("recusa criar quando a branch já existe", async () => {
  const execucao = `exec-${++n}`;
  await git(repo.raiz, "branch", `alma/${execucao}/parte-a`);
  await assert.rejects(criarWorktree(dados(execucao)), (e) => e instanceof ErroDeWorktree && /branch .* já existe/.test(e.message));
});

test("recusa criar com a segunda chamada igual", async () => {
  const execucao = `exec-${++n}`;
  await criarWorktree(dados(execucao));
  await assert.rejects(criarWorktree(dados(execucao)), ErroDeWorktree);
});

test("cria a partir de uma base informada, usando o SHA dela", async () => {
  const execucao = `exec-${++n}`;
  await git(repo.raiz, "branch", "outra-base");
  const { pasta } = await criarWorktree({ ...dados(execucao), base: "outra-base" });
  assert.equal((await git(pasta, "rev-parse", "HEAD")).trim(), (await git(repo.raiz, "rev-parse", "outra-base")).trim());
});

test("barra base que parece opção do git, sem criar pasta nem branch", async () => {
  const execucao = `exec-${++n}`;
  for (const base of ["--detach", "-f", "", "nao-existe"]) {
    await assert.rejects(criarWorktree({ ...dados(execucao), base }), ErroDeWorktree, base);
  }
  assert.equal(existsSync(path.join(path.dirname(repo.raiz), "repo.worktrees", execucao)), false);
  assert.equal((await git(repo.raiz, "branch", "--list", `alma/${execucao}/parte-a`)).trim(), "");
});

test("com tentativa 2, cria pasta e branch com sufixo .2 e deixa os da tentativa 1 como estão", async () => {
  const execucao = `exec-${++n}`;
  const primeira = await criarWorktree(dados(execucao));
  const segunda = await criarWorktree({ ...dados(execucao), tentativa: 2 });
  assert.equal(segunda.branch, `alma/${execucao}/parte-a.2`);
  assert.equal(segunda.pasta, `${primeira.pasta}.2`);
  assert.equal(existsSync(primeira.pasta), true);
  assert.equal(existsSync(path.join(segunda.pasta, "a.txt")), true);
});

test("recusa a tentativa cuja pasta já existe, sem reaproveitá-la", async () => {
  const execucao = `exec-${++n}`;
  await mkdir(path.join(path.dirname(repo.raiz), "repo.worktrees", execucao, "parte-a.2"), { recursive: true });
  await assert.rejects(criarWorktree({ ...dados(execucao), tentativa: 2 }), (e) => e instanceof ErroDeWorktree && /já existe/.test(e.message));
});
