import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { createIntegrationBranch } from "./createIntegrationBranch.mjs";
import { createWorktree } from "./createWorktree.mjs";
import { BranchOutsideRecordError } from "./branchOutsideRecordError.mjs";
import { MergeConflictError } from "./mergeConflictError.mjs";
import { WorktreeError } from "./worktreeError.mjs";
import { GitError } from "./gitError.mjs";
import { worktreeLocation } from "./worktreeLocation.mjs";
import { runGit } from "./runGit.mjs";
import { mergePartIntoIntegration } from "./mergePartIntoIntegration.mjs";
import { SOUL_AGENTS_IDENTITY } from "./soulAgentsIdentity.mjs";
import { recordPartWork } from "./recordPartWork.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

let repo;
let n = 0;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.limpar());
const git = (...args) => runGit(args, { cwd: repo.raiz });

async function newExecution() {
  const execucao = `exec-${++n}`;
  const { branch } = await createIntegrationBranch({ raizDoRepo: repo.raiz, execucao });
  return { execucao, integracao: branch };
}

async function partWithFile(execucao, parte, file, content) {
  const { pasta, branch } = await createWorktree({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao, parte });
  await writeFile(path.join(pasta, file), content);
  const base = (await git("rev-parse", "main")).trim();
  await recordPartWork({ pasta, base, arquivos: [file], mensagem: parte });
  return branch;
}

const join = (integracao, parte) => mergePartIntoIntegration({ raizDoRepo: repo.raiz, branchDaIntegracao: integracao, branchDaParte: parte, mensagem: `joins ${parte}` });

test("joins the part into the integration with two parents, without touching HEAD or the base", async () => {
  const { execucao, integracao } = await newExecution();
  const base = (await git("rev-parse", integracao)).trim();
  const parte = await partWithFile(execucao, "parte-a", "b.txt", "b\n");
  const result = await join(integracao, parte);
  assert.equal(result.juntou, true);
  assert.equal((await git("rev-parse", integracao)).trim(), result.sha);
  assert.equal((await git("rev-list", "--parents", "-n", "1", result.sha)).trim().split(" ").length, 3);
  assert.equal((await git("show", `${integracao}:b.txt`)), "b\n");
  assert.equal((await git("rev-parse", "main")).trim(), base);
});

test("part branch without a new commit: nothing to join", async () => {
  const { execucao, integracao } = await newExecution();
  const { branch } = await createWorktree({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao, parte: "parte-a" });
  const previous = (await git("rev-parse", integracao)).trim();
  assert.deepEqual(await join(integracao, branch), { juntou: false });
  assert.equal((await git("rev-parse", integracao)).trim(), previous);
});

test("joining the same part again does nothing", async () => {
  const { execucao, integracao } = await newExecution();
  const parte = await partWithFile(execucao, "parte-a", "b.txt", "b\n");
  await join(integracao, parte);
  assert.deepEqual(await join(integracao, parte), { juntou: false });
});

test("conflict: typed error with the files and the integration stays as it was", async () => {
  const { execucao, integracao } = await newExecution();
  const a = await partWithFile(execucao, "parte-a", "a.txt", "versao a\n");
  const b = await partWithFile(execucao, "parte-b", "a.txt", "versao b\n");
  await join(integracao, a);
  const previous = (await git("rev-parse", integracao)).trim();
  await assert.rejects(join(integracao, b), (e) => e instanceof MergeConflictError && e.arquivos.join() === "a.txt");
  assert.equal((await git("rev-parse", integracao)).trim(), previous);
});

test("two concurrent joins: both get in", async () => {
  const { execucao, integracao } = await newExecution();
  const a = await partWithFile(execucao, "parte-a", "b.txt", "b\n");
  const b = await partWithFile(execucao, "parte-b", "c.txt", "c\n");
  const [ra, rb] = await Promise.all([join(integracao, a), join(integracao, b)]);
  assert.equal(ra.juntou && rb.juntou, true);
  assert.equal(await git("show", `${integracao}:b.txt`), "b\n");
  assert.equal(await git("show", `${integracao}:c.txt`), "c\n");
});

test("if the integration moves in the middle, it rereads and tries again", async () => {
  const { execucao, integracao } = await newExecution();
  const a = await partWithFile(execucao, "parte-a", "b.txt", "b\n");
  const b = await partWithFile(execucao, "parte-b", "c.txt", "c\n");
  let first = true;
  const gitThatAdvances = async (args, options) => {
    if (first && args[0] === "update-ref") {
      first = false;
      await join(integracao, a); // another part joins before this one's update-ref
    }
    return runGit(args, options);
  };
  const r = await mergePartIntoIntegration({ raizDoRepo: repo.raiz, branchDaIntegracao: integracao, branchDaParte: b, mensagem: "joins b", git: gitThatAdvances });
  assert.equal(r.juntou, true);
  assert.equal(await git("show", `${integracao}:b.txt`), "b\n");
  assert.equal(await git("show", `${integracao}:c.txt`), "c\n");
});

async function emptyCommitOn(integracao) {
  const current = (await git("rev-parse", integracao)).trim();
  return (await git(...SOUL_AGENTS_IDENTITY, "commit-tree", `${current}^{tree}`, "-p", current, "-m", "other")).trim();
}

test("gives up with an error after the attempt limit when the integration keeps moving", async () => {
  const { execucao, integracao } = await newExecution();
  const a = await partWithFile(execucao, "parte-a", "b.txt", "b\n");
  const contention = async (args, options) => {
    if (args[0] === "update-ref") await git("update-ref", `refs/heads/${integracao}`, await emptyCommitOn(integracao));
    return runGit(args, options);
  };
  await assert.rejects(
    mergePartIntoIntegration({ raizDoRepo: repo.raiz, branchDaIntegracao: integracao, branchDaParte: a, mensagem: "m", limiteDeTentativas: 3, git: contention, esperar: async () => {} }),
    (e) => e instanceof GitError && /3 attempts/.test(e.message),
  );
});

test("an update-ref failure that is not a race rises at once, without retrying", async () => {
  const { execucao, integracao } = await newExecution();
  const a = await partWithFile(execucao, "parte-a", "b.txt", "b\n");
  const original = new GitError("disk full");
  let calls = 0;
  const failing = (args, options) => {
    if (args[0] !== "update-ref") return runGit(args, options);
    calls += 1;
    return Promise.reject(original);
  };
  await assert.rejects(mergePartIntoIntegration({ raizDoRepo: repo.raiz, branchDaIntegracao: integracao, branchDaParte: a, mensagem: "m", git: failing }), (e) => e === original);
  assert.equal(calls, 1);
});

test("nine concurrent joins: all get in", async () => {
  const { execucao, integracao } = await newExecution();
  const parts = [];
  for (let i = 1; i <= 9; i++) parts.push(await partWithFile(execucao, `parte-${i}`, `f${i}.txt`, `${i}\n`));
  const results = await Promise.all(parts.map((parte) => join(integracao, parte)));
  assert.equal(results.every((r) => r.juntou), true);
  for (let i = 1; i <= 9; i++) assert.equal(await git("show", `${integracao}:f${i}.txt`), `${i}\n`);
});

test("nonexistent integration: typed error", async () => {
  const { execucao } = await newExecution();
  const parte = await partWithFile(execucao, "parte-a", "b.txt", "b\n");
  await assert.rejects(join("soul-agents/nao-existe/_integracao", parte), (e) => e instanceof WorktreeError && /does not exist/.test(e.message));
});

test("nonexistent part branch: typed error", async () => {
  const { integracao } = await newExecution();
  await assert.rejects(join(integracao, "soul-agents/x/parte-z"), (e) => e instanceof WorktreeError && /does not exist/.test(e.message));
});

test("with the recorded sha: joins that commit; if the branch moved afterward, refuses with a typed error and does not join", async () => {
  const { execucao, integracao } = await newExecution();
  const parte = await partWithFile(execucao, "parte-a", "b.txt", "b\n");
  const recorded = (await git("rev-parse", parte)).trim();
  const previous = (await git("rev-parse", integracao)).trim();
  const worktree = worktreeLocation({ raizDoRepo: repo.raiz, execucao, parte: "parte-a", pastaTemporaria: repo.pastaTemporaria }).pasta;
  await writeFile(path.join(worktree, "intruso.txt"), "i\n");
  await runGit(["add", "."], { cwd: worktree });
  await runGit([...SOUL_AGENTS_IDENTITY, "commit", "-m", "after the record"], { cwd: worktree });
  await assert.rejects(
    mergePartIntoIntegration({ raizDoRepo: repo.raiz, branchDaIntegracao: integracao, branchDaParte: parte, shaDaParte: recorded, mensagem: "joins" }),
    (error) => error instanceof BranchOutsideRecordError && error.registrado === recorded,
  );
  assert.equal((await git("rev-parse", integracao)).trim(), previous);
});

test("with the recorded sha and the branch at it: joins", async () => {
  const { execucao, integracao } = await newExecution();
  const parte = await partWithFile(execucao, "parte-a", "b.txt", "b\n");
  const recorded = (await git("rev-parse", parte)).trim();
  const result = await mergePartIntoIntegration({ raizDoRepo: repo.raiz, branchDaIntegracao: integracao, branchDaParte: parte, shaDaParte: recorded, mensagem: "joins" });
  assert.equal(result.juntou, true);
  assert.equal((await git("show", `${integracao}:b.txt`)), "b\n");
});
