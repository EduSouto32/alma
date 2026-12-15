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

const data = (execucao, parte = "parte-a") => ({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao, parte });
const git = (cwd, ...args) => runGit(args, { cwd });

test("creates the worktree in the contract's folder and branch", async () => {
  const execucao = `exec-${++n}`;
  const { pasta, branch } = await createWorktree(data(execucao));
  assert.equal(branch, `soul-agents/${execucao}/parte-a`);
  assert.equal(pasta, path.join(path.dirname(repo.raiz), "repo.worktrees", execucao, "parte-a"));
  assert.equal(existsSync(path.join(pasta, "a.txt")), true);
  assert.equal((await git(pasta, "rev-parse", "--abbrev-ref", "HEAD")).trim(), branch);
});

test("refuses to create when the folder already exists", async () => {
  const execucao = `exec-${++n}`;
  await mkdir(path.join(path.dirname(repo.raiz), "repo.worktrees", execucao, "parte-a"), { recursive: true });
  await assert.rejects(createWorktree(data(execucao)), (e) => e instanceof WorktreeError && /already exists/.test(e.message));
});

test("refuses to create when the branch already exists", async () => {
  const execucao = `exec-${++n}`;
  await git(repo.raiz, "branch", `soul-agents/${execucao}/parte-a`);
  await assert.rejects(createWorktree(data(execucao)), (e) => e instanceof WorktreeError && /branch .* already exists/.test(e.message));
});

test("refuses to create on a second identical call", async () => {
  const execucao = `exec-${++n}`;
  await createWorktree(data(execucao));
  await assert.rejects(createWorktree(data(execucao)), WorktreeError);
});

test("creates from a given base, using its SHA", async () => {
  const execucao = `exec-${++n}`;
  await git(repo.raiz, "branch", "outra-base");
  const { pasta } = await createWorktree({ ...data(execucao), base: "outra-base" });
  assert.equal((await git(pasta, "rev-parse", "HEAD")).trim(), (await git(repo.raiz, "rev-parse", "outra-base")).trim());
});

test("blocks a base that looks like a git option, without creating folder or branch", async () => {
  const execucao = `exec-${++n}`;
  for (const base of ["--detach", "-f", "", "nao-existe"]) {
    await assert.rejects(createWorktree({ ...data(execucao), base }), WorktreeError, base);
  }
  assert.equal(existsSync(path.join(path.dirname(repo.raiz), "repo.worktrees", execucao)), false);
  assert.equal((await git(repo.raiz, "branch", "--list", `soul-agents/${execucao}/parte-a`)).trim(), "");
});

test("with attempt 2, creates folder and branch with the .2 suffix and leaves attempt 1's as they are", async () => {
  const execucao = `exec-${++n}`;
  const first = await createWorktree(data(execucao));
  const second = await createWorktree({ ...data(execucao), tentativa: 2 });
  assert.equal(second.branch, `soul-agents/${execucao}/parte-a.2`);
  assert.equal(second.pasta, `${first.pasta}.2`);
  assert.equal(existsSync(first.pasta), true);
  assert.equal(existsSync(path.join(second.pasta, "a.txt")), true);
});

test("refuses the attempt whose folder already exists, without reusing it", async () => {
  const execucao = `exec-${++n}`;
  await mkdir(path.join(path.dirname(repo.raiz), "repo.worktrees", execucao, "parte-a.2"), { recursive: true });
  await assert.rejects(createWorktree({ ...data(execucao), tentativa: 2 }), (e) => e instanceof WorktreeError && /already exists/.test(e.message));
});
