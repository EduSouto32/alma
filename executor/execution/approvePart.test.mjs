import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { approvePart } from "./approvePart.mjs";
import { ExecutionError } from "./executionError.mjs";
import { runPlan } from "./runPlan.mjs";
import { createFakeAdapter, createRepositoryWithCheck, createFakeReviewer, writerPart, testPlan, veredito } from "./executionForTest.mjs";
import { readRecord } from "./readRecord.mjs";
import { lockExecution } from "./lockExecution.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.limpar())));

/** A real execution in which part "a" (revisar: true) ends in aguardando-revisao (reviewer NAO_PROVADO). */
async function executionAwaitingReview({ partes = [writerPart("a", { revisar: true })], roteiro = { a: { arquivos: { "a/x.txt": "1" } } } } = {}) {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  const result = await runPlan({
    plano: testPlan(partes),
    raizDoRepo: repo.raiz,
    pastaTemporaria: repo.pastaTemporaria,
    executionsFolder: repo.executionsFolder,
    adaptadores: { gemini: createFakeAdapter(roteiro).adaptador },
    base: "main",
    lerCota: async () => "normal",
    reviewer: createFakeReviewer([veredito("NAO_PROVADO", [], "não deu para rodar")]).reviewer,
  });
  const approve = (changes = {}) => approvePart({
    raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, executionsFolder: repo.executionsFolder, execucao: result.id, parte: "a", ...changes,
  });
  const worktree = path.join(path.dirname(repo.raiz), "repo.worktrees", result.id, "a");
  const partBranch = `soul-agents/${result.id}/a`;
  const record = () => readRecord(result.pastaDaExecucao);
  const inIntegration = async () => (await runGit(["ls-tree", "-r", "--name-only", result.branchDaIntegracao], { cwd: repo.raiz })).split("\n");
  return { repo, result, approve, worktree, partBranch, record, inIntegration };
}

const partOf = async (record, id = "a") => (await record()).partes.find((part) => part.id === id);

test("approves the aguardando-revisao part: merges the recorded commit, marks it pronta, notes the approval and removes the worktree", async () => {
  const { approve, record, inIntegration, worktree, partBranch, repo, result } = await executionAwaitingReview();
  const before = await partOf(record);
  assert.equal(before.estado, "aguardando-revisao");
  assert.ok(!(await inIntegration()).includes("a/x.txt"));

  const response = await approve({ agora: () => new Date("2030-01-02T03:04:05.000Z") });
  assert.deepEqual(response, { aprovada: true, nota: null });

  const afterApproval = await partOf(record);
  assert.equal(afterApproval.estado, "pronta");
  assert.deepEqual(afterApproval.aprovacao, { instante: "2030-01-02T03:04:05.000Z" });
  assert.equal(afterApproval.sha, before.sha);
  assert.match(afterApproval.resumo, /NAO_PROVADO/);
  assert.match(afterApproval.resumo, /approved by hand$/);
  assert.ok((await inIntegration()).includes("a/x.txt"));
  assert.equal(existsSync(worktree), false);
  assert.equal((await runGit(["branch", "--list", partBranch], { cwd: repo.raiz })).trim(), "");
  assert.equal(existsSync(path.join(result.pastaDaExecucao, "execucao.trava")), false, "the lock is released");
});

test("a part that is not aguardando-revisao: refuses, stating the current state, and nothing changes", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  const result = await runPlan({
    plano: testPlan([writerPart("a", { revisar: true })]),
    raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, executionsFolder: repo.executionsFolder,
    adaptadores: { gemini: createFakeAdapter({ a: { arquivos: { "a/x.txt": "1" } } }).adaptador },
    base: "main", lerCota: async () => "normal", reviewer: createFakeReviewer([veredito("PASSOU")]).reviewer,
  });
  await assert.rejects(
    approvePart({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, executionsFolder: repo.executionsFolder, execucao: result.id, parte: "a" }),
    (error) => error instanceof ExecutionError && /is pronta/.test(error.message),
  );
});

test("missing part and missing execution: ExecutionError", async () => {
  const { approve } = await executionAwaitingReview();
  await assert.rejects(approve({ parte: "zzz" }), (error) => error instanceof ExecutionError && /"zzz" does not exist/.test(error.message));
  await assert.rejects(approve({ execucao: "20990101-000000-nao-existe" }), (error) => error instanceof ExecutionError && /does not exist/.test(error.message));
  await assert.rejects(approve({ execucao: "../fora" }), ExecutionError);
});

test("the branch moved after the record: nothing is merged, the part stays in aguardando-revisao and the message says what to do", async () => {
  const { approve, record, inIntegration, worktree, partBranch, repo, result } = await executionAwaitingReview();
  const before = await partOf(record);
  await runGit(["-c", "user.name=x", "-c", "user.email=x@example.com", "commit", "--allow-empty", "-m", "afterApproval"], { cwd: worktree });
  const moved = (await runGit(["rev-parse", partBranch], { cwd: repo.raiz })).trim();
  assert.notEqual(moved, before.sha);

  const response = await approve();
  assert.equal(response.aprovada, false);
  assert.match(response.motivo, /the branch .* is at/);
  assert.match(response.motivo, /stays in aguardando-revisao/);
  assert.ok(response.motivo.includes(before.sha), "says the recorded sha");
  assert.ok(response.motivo.includes(`reset branch ${partBranch} to it in the worktree`));
  assert.ok(response.motivo.includes(`node executor/resume.mjs ${result.id} --refazer a`));
  const afterApproval = await partOf(record);
  assert.equal(afterApproval.estado, "aguardando-revisao");
  assert.equal(afterApproval.aprovacao, undefined);
  assert.ok(!(await inIntegration()).includes("a/x.txt"));
  assert.equal(existsSync(worktree), true);
});

test("conflict with the integration: nothing is merged and the part stays in aguardando-revisao", async () => {
  const { approve, record, inIntegration, worktree, result, repo } = await executionAwaitingReview();
  const before = await partOf(record);
  const otherFolder = path.join(path.dirname(repo.raiz), "outro-na-integracao");
  const git = (folder, ...args) => runGit(["-c", "user.name=x", "-c", "user.email=x@example.com", ...args], { cwd: folder });
  await git(repo.raiz, "worktree", "add", otherFolder, result.branchDaIntegracao);
  await mkdir(path.join(otherFolder, "a"), { recursive: true });
  await writeFile(path.join(otherFolder, "a/x.txt"), "outro conteúdo");
  await git(otherFolder, "add", ".");
  await git(otherFolder, "commit", "-m", "outro");
  await git(repo.raiz, "worktree", "remove", otherFolder);

  const response = await approve();
  assert.equal(response.aprovada, false);
  assert.match(response.motivo, /conflicts with .* in: a\/x\.txt/);
  assert.match(response.motivo, /stays in aguardando-revisao/);
  assert.ok(response.motivo.includes(`node executor/resume.mjs ${result.id} --refazer a`));
  assert.doesNotMatch(response.motivo, /Resolve/);
  const afterApproval = await partOf(record);
  assert.equal(afterApproval.estado, "aguardando-revisao");
  assert.equal(afterApproval.sha, before.sha);
  assert.equal(await runGit(["show", `${result.branchDaIntegracao}:a/x.txt`], { cwd: repo.raiz }), "outro conteúdo");
  assert.ok((await inIntegration()).includes("a/x.txt"));
  assert.equal(existsSync(worktree), true);
});

test("second approval of the same part: refuses, because it is already pronta", async () => {
  const { approve } = await executionAwaitingReview();
  assert.equal((await approve()).aprovada, true);
  await assert.rejects(approve(), (error) => error instanceof ExecutionError && /is pronta/.test(error.message));
});

test("loose change in the worktree does not enter the merge: the part becomes pronta, the worktree stays and the note warns", async () => {
  const { approve, record, inIntegration, worktree } = await executionAwaitingReview();
  await writeFile(path.join(worktree, "solto.txt"), "não commitado");
  const response = await approve();
  assert.equal(response.aprovada, true);
  assert.match(response.nota, /worktree kept for inspection/);
  const afterApproval = await partOf(record);
  assert.equal(afterApproval.estado, "pronta");
  assert.match(afterApproval.resumo, /approved by hand\nworktree kept for inspection/);
  const files = await inIntegration();
  assert.ok(files.includes("a/x.txt"));
  assert.ok(!files.includes("solto.txt"));
  assert.equal(existsSync(path.join(worktree, "solto.txt")), true);
});

test("execution locked by another process: refuses without changing the record", async () => {
  const { approve, record, result, inIntegration } = await executionAwaitingReview();
  const lock = await lockExecution(result.pastaDaExecucao);
  try {
    await assert.rejects(approve(), (error) => error instanceof ExecutionError && /is already running/.test(error.message));
  } finally {
    await lock.liberar();
  }
  assert.equal((await partOf(record)).estado, "aguardando-revisao");
  assert.ok(!(await inIntegration()).includes("a/x.txt"));
});

test("aguardando-revisao part without recorded worktree or commit: refuses", async () => {
  const { approve, result } = await executionAwaitingReview();
  const filePath = path.join(result.pastaDaExecucao, "execucao.json");
  const record = JSON.parse(await readFile(filePath, "utf8"));
  record.partes[0].sha = null;
  await writeFile(filePath, JSON.stringify(record));
  await assert.rejects(approve(), (error) => error instanceof ExecutionError && /has no recorded worktree and commit/.test(error.message) && /resume\.mjs .* --refazer a/.test(error.message));
});

test("the record write fails after the merge: the merge stays, the record stays in aguardando-revisao and the message points to resuming", async () => {
  const { approve, record, inIntegration, result } = await executionAwaitingReview();
  const diskFailure = new Error("disco cheio");
  await assert.rejects(
    approve({ gravar: async () => { throw diskFailure; } }),
    (error) => !(error instanceof ExecutionError)
      && error.message === `the part is already in the integration, but the record was not saved; run node executor/resume.mjs ${result.id}`
      && error.cause === diskFailure,
  );
  assert.ok((await inIntegration()).includes("a/x.txt"));
  assert.equal((await partOf(record)).estado, "aguardando-revisao");
  assert.equal(existsSync(path.join(result.pastaDaExecucao, "execucao.trava")), false, "the lock is released");
});
