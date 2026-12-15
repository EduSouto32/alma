import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { createWorktree } from "./createWorktree.mjs";
import { WorktreeError } from "./worktreeError.mjs";
import { runGit } from "./runGit.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

let repo;
let n = 0;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.limpar());

const dados = (execucao, parte = "parte-a") => ({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao, parte });
const git = (cwd, ...argumentos) => runGit(argumentos, { cwd });

test("cria o worktree na pasta e na branch do contrato", async () => {
  const execucao = `exec-${++n}`;
  const { pasta, branch } = await createWorktree(dados(execucao));
  assert.equal(branch, `soul-agents/${execucao}/parte-a`);
  assert.equal(pasta, path.join(path.dirname(repo.raiz), "repo.worktrees", execucao, "parte-a"));
  assert.equal(existsSync(path.join(pasta, "a.txt")), true);
  assert.equal((await git(pasta, "rev-parse", "--abbrev-ref", "HEAD")).trim(), branch);
});

test("recusa criar quando a pasta já existe", async () => {
  const execucao = `exec-${++n}`;
  await mkdir(path.join(path.dirname(repo.raiz), "repo.worktrees", execucao, "parte-a"), { recursive: true });
  await assert.rejects(createWorktree(dados(execucao)), (e) => e instanceof WorktreeError && /já existe/.test(e.message));
});

test("recusa criar quando a branch já existe", async () => {
  const execucao = `exec-${++n}`;
  await git(repo.raiz, "branch", `soul-agents/${execucao}/parte-a`);
  await assert.rejects(createWorktree(dados(execucao)), (e) => e instanceof WorktreeError && /branch .* já existe/.test(e.message));
});

test("recusa criar com a segunda chamada igual", async () => {
  const execucao = `exec-${++n}`;
  await createWorktree(dados(execucao));
  await assert.rejects(createWorktree(dados(execucao)), WorktreeError);
});

test("cria a partir de uma base informada, usando o SHA dela", async () => {
  const execucao = `exec-${++n}`;
  await git(repo.raiz, "branch", "outra-base");
  const { pasta } = await createWorktree({ ...dados(execucao), base: "outra-base" });
  assert.equal((await git(pasta, "rev-parse", "HEAD")).trim(), (await git(repo.raiz, "rev-parse", "outra-base")).trim());
});

test("barra base que parece opção do git, sem criar pasta nem branch", async () => {
  const execucao = `exec-${++n}`;
  for (const base of ["--detach", "-f", "", "nao-existe"]) {
    await assert.rejects(createWorktree({ ...dados(execucao), base }), WorktreeError, base);
  }
  assert.equal(existsSync(path.join(path.dirname(repo.raiz), "repo.worktrees", execucao)), false);
  assert.equal((await git(repo.raiz, "branch", "--list", `soul-agents/${execucao}/parte-a`)).trim(), "");
});

test("com tentativa 2, cria pasta e branch com sufixo .2 e deixa os da tentativa 1 como estão", async () => {
  const execucao = `exec-${++n}`;
  const primeira = await createWorktree(dados(execucao));
  const segunda = await createWorktree({ ...dados(execucao), tentativa: 2 });
  assert.equal(segunda.branch, `soul-agents/${execucao}/parte-a.2`);
  assert.equal(segunda.pasta, `${primeira.pasta}.2`);
  assert.equal(existsSync(primeira.pasta), true);
  assert.equal(existsSync(path.join(segunda.pasta, "a.txt")), true);
});

test("recusa a tentativa cuja pasta já existe, sem reaproveitá-la", async () => {
  const execucao = `exec-${++n}`;
  await mkdir(path.join(path.dirname(repo.raiz), "repo.worktrees", execucao, "parte-a.2"), { recursive: true });
  await assert.rejects(createWorktree({ ...dados(execucao), tentativa: 2 }), (e) => e instanceof WorktreeError && /já existe/.test(e.message));
});
