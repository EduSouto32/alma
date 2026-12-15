import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { ExecutionError } from "./executionError.mjs";
import { runPlan } from "./runPlan.mjs";
import { writeRecord } from "./writeRecord.mjs";
import { readRecord } from "./readRecord.mjs";
import { resumeExecution } from "./resumeExecution.mjs";
import { LOCK_FILE } from "./lockExecution.mjs";
import {
  createFakeAdapter, createRepositoryWithCheck, createFakeReviewer, writerPart, readerPart, testPlan, veredito,
} from "./executionForTest.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.limpar())));

/** Runs the plan once (the execution that "stopped") and returns the repository and the id to resume. */
async function firstRun(parts, { roteiro, cota = "normal", reviewer = createFakeReviewer().reviewer } = {}) {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  const fake = createFakeAdapter(roteiro);
  const result = await runPlan({
    plano: testPlan(parts), raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, executionsFolder: repo.executionsFolder,
    adaptadores: { gemini: fake.adaptador, implementer: fake.adaptador }, base: "main", lerCota: async () => cota, reviewer,
  });
  return { repo, id: result.id, result, pasta: result.pastaDaExecucao };
}

async function resume({ repo, id }, { roteiro, cota = "normal", reviewer = createFakeReviewer().reviewer, ...options } = {}) {
  const fake = createFakeAdapter(roteiro);
  const result = await resumeExecution({
    id, raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, executionsFolder: repo.executionsFolder,
    montar: async () => ({ adaptadores: { gemini: fake.adaptador, implementer: fake.adaptador }, reviewer }),
    lerCota: async () => cota, ...options,
  });
  const record = await readRecord(result.pastaDaExecucao);
  return { result, record, fake, states: Object.fromEntries(record.partes.map((part) => [part.id, part.estado])) };
}

/** Simulates the process that died: the record gets parts "rodando" back and no final situation. */
async function asDeadProcess({ pasta }, change) {
  const record = await readRecord(pasta);
  for (const part of record.partes) change(part);
  delete record.situacao; delete record.motivo; delete record.fim; delete record.checkFinal;
  await writeRecord(pasta, record);
}

const refusal = (promise, text) => assert.rejects(promise, (error) => error instanceof ExecutionError && text.test(error.message));

test("a part that failed runs again, the ready ones do not run again, and the resume stays in the record", async () => {
  const parts = [writerPart("a"), writerPart("b")];
  const execution = await firstRun(parts, { roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { lanca: "caiu" } } });
  assert.equal(execution.result.codigo, 1);
  const { result, record, fake, states } = await resume(execution, { roteiro: { b: { arquivos: { "b/y.txt": "2" } } }, seguirNoLimite: true });
  assert.equal(result.codigo, 0);
  assert.equal(result.situacao, "concluida");
  assert.deepEqual(states, { a: "pronta", b: "pronta" });
  assert.deepEqual(fake.estado.chamadas, ["b"]);
  assert.equal(record.checkFinal.verde, true);
  assert.equal(record.retomadas.length, 1);
  const [resumption] = record.retomadas;
  assert.deepEqual({ ...resumption, inicio: typeof resumption.inicio }, {
    inicio: "string", seguirNoLimite: true, refazer: [], situacaoAnterior: "incompleta", motivoAnterior: null,
  });
  const arquivos = (await runGit(["ls-tree", "-r", "--name-only", result.branchDaIntegracao], { cwd: execution.repo.raiz })).split("\n");
  assert.ok(arquivos.includes("a/x.txt") && arquivos.includes("b/y.txt"));
});

test("a part blocked by another's failure runs again together with it", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b", { dependeDe: ["a"] })], { roteiro: { a: { lanca: "caiu" } } });
  const { result, fake, states } = await resume(execution);
  assert.equal(result.codigo, 0);
  assert.deepEqual(states, { a: "pronta", b: "pronta" });
  assert.deepEqual(fake.estado.chamadas, ["a", "b"]);
});

test("aguardando-revisao stays as it is without --refazer: nothing runs and the execution stays incompleta", async () => {
  const execution = await firstRun([writerPart("a", { revisar: true })], { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  const { result, fake, states } = await resume(execution);
  assert.equal(states.a, "aguardando-revisao");
  assert.equal(result.codigo, 1);
  assert.deepEqual(fake.estado.chamadas, []);
});

test("--refazer puts the aguardando-revisao part back to run in a new attempt", async () => {
  const execution = await firstRun([writerPart("a", { revisar: true })], { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  const { result, record, fake, states } = await resume(execution, {
    refazer: ["a", "a"], roteiro: { a: { arquivos: { "a/x.txt": "2" } } }, reviewer: createFakeReviewer([veredito("PASSOU")]).reviewer,
  });
  assert.deepEqual(fake.estado.chamadas, ["a"]);
  assert.equal(states.a, "pronta");
  assert.equal(result.codigo, 0);
  assert.equal(record.partes[0].tentativas, 2);
  assert.deepEqual(record.retomadas[0].refazer, ["a"]);
});

test("--refazer only applies to an aguardando-revisao part, and the part must be in the plan; the record does not change", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { roteiro: { b: { lanca: "caiu" } } });
  const before = await readRecord(execution.pasta);
  await refusal(resume(execution, { refazer: ["b"] }), /--refazer only applies to a part in aguardando-revisao: b \(falhou\)/);
  await refusal(resume(execution, { refazer: ["a"] }), /a \(pronta\)/);
  await refusal(resume(execution, { refazer: ["z"] }), /not in the plan: z/);
  assert.deepEqual(await readRecord(execution.pasta), before);
});

test("a concluida execution has nothing to resume", async () => {
  const execution = await firstRun([writerPart("a")]);
  assert.equal(execution.result.situacao, "concluida");
  await refusal(resume(execution), /is already concluida/);
});

test("an execution without plano.json is refused with the reason", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { roteiro: { b: { lanca: "caiu" } } });
  await rm(path.join(execution.pasta, "plano.json"));
  await refusal(resume(execution), /has no plano\.json/);
});

test("a stored plan with ids or roles different from the record is refused", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { roteiro: { b: { lanca: "caiu" } } });
  const originalPlan = testPlan([writerPart("a"), writerPart("b")]);
  await writeFile(path.join(execution.pasta, "plano.json"), JSON.stringify(testPlan([writerPart("a"), writerPart("c")])));
  await refusal(resume(execution), /b is only in the record; c is only in the plan|c is only in the plan; b is only in the record/);
  await writeFile(path.join(execution.pasta, "plano.json"), JSON.stringify({ ...originalPlan, partes: [writerPart("a"), readerPart("b")] }));
  await refusal(resume(execution), /b has role explorar in the plan and mecanico in the record/);
});

test("an execution that does not exist is refused", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  await refusal(resume({ repo, id: "20260105-030409-a1b2" }), /does not exist/);
});

test("dead process after the merge and before saving: the part becomes pronta and does not run again, with the final check", async () => {
  const execution = await firstRun([writerPart("a", { arquivos: ["a/"] })], { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  await asDeadProcess(execution, (part) => { part.estado = "rodando"; });
  const { result, record, fake, states } = await resume(execution);
  assert.deepEqual(fake.estado.chamadas, []);
  assert.equal(states.a, "pronta");
  assert.equal(record.partes[0].resumo, "merge found in the integration; the record did not manage to save it");
  assert.equal(result.codigo, 0);
  assert.equal(record.checkFinal.verde, true);
  assert.equal(record.retomadas[0].situacaoAnterior, null);
});

test("a merge made counts even with the part marked falhou and with a check sha that did not pass", async () => {
  const execution = await firstRun([writerPart("a")], { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  await asDeadProcess(execution, (part) => { part.estado = "falhou"; });
  const { states, fake } = await resume(execution);
  assert.equal(states.a, "pronta");
  assert.deepEqual(fake.estado.chamadas, []);
});

test("dead process during the part, without merge: it becomes falhou, goes back to pendente and runs in a new attempt", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { lanca: "caiu" } } });
  await asDeadProcess(execution, (part) => { if (part.id === "b") part.estado = "rodando"; });
  const { result, record, fake, states } = await resume(execution, { roteiro: { b: { arquivos: { "b/y.txt": "2" } } } });
  assert.deepEqual(fake.estado.chamadas, ["b"]);
  assert.deepEqual(states, { a: "pronta", b: "pronta" });
  assert.equal(result.codigo, 0);
  assert.equal(record.partes[1].historico.at(-1).resumo, "the process died before saving the part's outcome");
});

test("a merge by another author with the same message proves nothing", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { lanca: "caiu" } } });
  const { raiz } = execution.repo;
  const branch = `soul-agents/${execution.id}/_integracao`;
  const git = (...args) => runGit(args, { cwd: raiz });
  await git("checkout", "-q", "--detach", branch);
  await git("commit", "--allow-empty", "-q", "-m", "junta a part b");
  const sha = (await git("rev-parse", "HEAD")).trim();
  await git("checkout", "-q", "main");
  await git("update-ref", `refs/heads/${branch}`, sha);
  const { fake, states } = await resume(execution, { roteiro: { b: { arquivos: { "b/y.txt": "2" } } } });
  assert.equal(states.b, "pronta");
  assert.deepEqual(fake.estado.chamadas, ["b"], "b ran: the commit without both parents and from another author does not count as a merge");
});

/** The resume with one fake adapter per executor, to know who ran the part. */
async function retomarPorExecutor(execution, { roteiro, ...options } = {}) {
  const fakes = Object.fromEntries(["gemini", "opencode", "implementer"].map((executor) => [executor, createFakeAdapter(roteiro)]));
  const perExecutor = (read) => Object.fromEntries(Object.entries(fakes).map(([executor, fake]) => [executor, read(fake)]));
  const resumption = await resume(execution, {
    montar: async () => ({ adaptadores: perExecutor((fake) => fake.adaptador), reviewer: createFakeReviewer().reviewer }),
    ...options,
  });
  return { ...resumption, calls: perExecutor((fake) => [...fake.estado.chamadas].sort()) };
}

const whoRan = (part) => [part.executor, part.motivoDaTroca];
const SWITCH_REASON = "Gemini at the quota limit";

/** The part that went to implementer by the switch and failed. */
const failedOnReserve = () => firstRun([writerPart("a")], { cota: "gemini-no-limite", roteiro: { a: { lanca: "caiu" } } });

test("the resume keeps the recorded executor, even with gemini back", async () => {
  const execution = await failedOnReserve();
  const { calls, record, states } = await retomarPorExecutor(execution, { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  assert.deepEqual(calls, { gemini: [], opencode: [], implementer: ["a"] });
  assert.equal(states.a, "pronta");
  assert.deepEqual(whoRan(record.partes[0]), ["implementer", SWITCH_REASON]);
  assert.deepEqual(whoRan(record.partes[0].historico[0]), ["implementer", SWITCH_REASON]);
});

test("the recorded executor survives a resume in which the part only waited", async () => {
  const execution = await failedOnReserve();
  const waited = await retomarPorExecutor(execution, { cota: "os-dois-no-limite" });
  assert.equal(waited.states.a, "pendente");
  const { calls, record } = await retomarPorExecutor(execution);
  assert.deepEqual(calls, { gemini: [], opencode: [], implementer: ["a"] });
  assert.deepEqual(whoRan(record.partes[0]), ["implementer", SWITCH_REASON]);
});

test("resume in which the recorded executor is at the limit: the part is chosen again", async () => {
  const execution = await failedOnReserve();
  const { calls, record } = await retomarPorExecutor(execution, { cota: "claude-no-limite" });
  assert.deepEqual(calls, { gemini: ["a"], opencode: [], implementer: [] });
  assert.deepEqual(whoRan(record.partes[0]), ["gemini", null]);
  assert.deepEqual(whoRan(record.partes[0].historico[0]), ["implementer", SWITCH_REASON]);
});

test("explore keeps the recorded opencode, even if the split would give gemini", async () => {
  const execution = await firstRun([readerPart("a"), writerPart("b")], { roteiro: { b: { lanca: "caiu" } } });
  await asDeadProcess(execution, (part) => {
    if (part.id === "a") Object.assign(part, { estado: "rodando", executor: "opencode", motivoDaTroca: SWITCH_REASON });
  });
  const { calls, record } = await retomarPorExecutor(execution);
  assert.deepEqual(calls, { gemini: ["b"], opencode: ["a"], implementer: [] });
  assert.deepEqual(whoRan(record.partes[0]), ["opencode", SWITCH_REASON]);
});

test("a part that never ran is chosen from scratch on resume", async () => {
  const execution = await firstRun([writerPart("a")], { cota: "os-dois-no-limite" });
  const { calls, record } = await retomarPorExecutor(execution, { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  assert.deepEqual(calls, { gemini: ["a"], opencode: [], implementer: [] });
  assert.deepEqual(whoRan(record.partes[0]), ["gemini", null]);
});

test("old record, without executor nor motivoDaTroca in the parts and history: chooses the executor from scratch and finishes", async () => {
  const execution = await failedOnReserve();
  await resume(execution, { roteiro: { a: { lanca: "caiu de novo" } } });
  const old = await readRecord(execution.pasta);
  assert.equal(old.partes[0].historico.length, 1);
  for (const part of old.partes) {
    delete part.executor;
    delete part.motivoDaTroca;
    for (const attempt of part.historico) {
      delete attempt.executor;
      delete attempt.motivoDaTroca;
    }
  }
  await writeRecord(execution.pasta, old);
  const { result, calls, record, states } = await retomarPorExecutor(execution, {
    roteiro: { a: { arquivos: { "a/x.txt": "1" } } },
  });
  assert.equal(result.codigo, 0);
  assert.equal(result.situacao, "concluida");
  assert.deepEqual(states, { a: "pronta" });
  assert.deepEqual(calls, { gemini: ["a"], opencode: [], implementer: [] });
  assert.deepEqual(whoRan(record.partes[0]), ["gemini", null]);
  assert.deepEqual(whoRan(record.partes[0].historico[1]), [null, null]);
});

test("resume with Gemini at the limit: explore split and the writing part go to the reserves", async () => {
  const parts = [readerPart("a"), writerPart("b")];
  const execution = await firstRun(parts, { cota: "os-dois-no-limite" });
  const { calls, record } = await retomarPorExecutor(execution, { cota: "gemini-no-limite" });
  assert.deepEqual(calls, { gemini: [], opencode: ["a"], implementer: ["b"] });
  assert.deepEqual(record.partes.map(whoRan), [["opencode", SWITCH_REASON], ["implementer", SWITCH_REASON]]);
});

test("resume: the rule part waits with Claude at the limit", async () => {
  const execution = await firstRun([writerPart("a", { papel: "regra", revisar: true })], { cota: "os-dois-no-limite" });
  const { calls, record, result } = await retomarPorExecutor(execution, { cota: "claude-no-limite" });
  assert.equal(result.codigo, 3);
  assert.deepEqual(calls, { gemini: [], opencode: [], implementer: [] });
  assert.equal(record.partes[0].resumo, "Claude at the quota limit, and the part requires review");
});

test("resume after quota: the pending part runs when the quota returns, and stays pending again if still at the limit", async () => {
  const execution = await firstRun([writerPart("a")], { cota: "os-dois-no-limite" });
  assert.equal(execution.result.codigo, 3);
  const stillAtLimit = await resume(execution, { cota: "os-dois-no-limite" });
  assert.equal(stillAtLimit.result.codigo, 3);
  assert.equal(stillAtLimit.result.situacao, "parou-pela-cota");
  assert.equal(stillAtLimit.record.retomadas.length, 1);
  const { result, record, fake } = await resume(execution, { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  assert.equal(result.codigo, 0);
  assert.deepEqual(fake.estado.chamadas, ["a"]);
  assert.equal(record.retomadas.length, 2);
  assert.equal(record.retomadas[1].situacaoAnterior, "parou-pela-cota");
});

test("--seguir-no-limite on resume runs the part without reading the quota", async () => {
  const execution = await firstRun([readerPart("a")], { cota: "os-dois-no-limite" });
  const { result, record } = await resume(execution, {
    cota: "os-dois-no-limite", seguirNoLimite: true, lerCota: async () => { throw new Error("should not read the quota"); },
  });
  assert.equal(result.codigo, 0);
  assert.equal(record.retomadas[0].seguirNoLimite, true);
});

test("everything ready and the final check red: only the final check runs again", async () => {
  const execution = await firstRun([writerPart("a", { arquivos: ["a/", "F1.txt"] }), writerPart("b", { arquivos: ["b/", "F2.txt"] })], {
    roteiro: { a: { arquivos: { "a/x.txt": "1", "F1.txt": "1" } }, b: { arquivos: { "b/y.txt": "2", "F2.txt": "1" } } },
  });
  assert.equal(execution.result.codigo, 1);
  const { result, record, fake } = await resume(execution);
  assert.deepEqual(fake.estado.chamadas, []);
  assert.equal(result.codigo, 1);
  assert.equal(record.checkFinal.verde, false);
  assert.equal(record.retomadas.length, 1);
});

test("missing integration branch: recreates it from the record's base if no part is ready", async () => {
  const execution = await firstRun([writerPart("a")], { cota: "os-dois-no-limite" });
  await runGit(["branch", "-D", `soul-agents/${execution.id}/_integracao`], { cwd: execution.repo.raiz });
  const { result, record, states } = await resume(execution, { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  assert.equal(result.codigo, 0);
  assert.equal(states.a, "pronta");
  assert.equal(record.integracao.base, record.base);
});

test("missing integration branch with a ready part: refuses, without changing the record", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { roteiro: { b: { lanca: "caiu" } } });
  await runGit(["branch", "-D", `soul-agents/${execution.id}/_integracao`], { cwd: execution.repo.raiz });
  const before = await readRecord(execution.pasta);
  await refusal(resume(execution), /no longer exists, but there are ready parts \(a\)/);
  assert.deepEqual(await readRecord(execution.pasta), before);
});

test("the execution lock holds from start to end: another live process holds it, and it is released afterwards", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { roteiro: { b: { lanca: "caiu" } } });
  const lockFile = path.join(execution.pasta, LOCK_FILE);
  await writeFile(lockFile, JSON.stringify({ pid: process.pid, instante: new Date().toISOString(), token: "de-outro" }));
  const before = await readRecord(execution.pasta);
  await refusal(resume(execution), /is already running/);
  assert.deepEqual(await readRecord(execution.pasta), before);
  assert.equal(existsSync(lockFile), true, "the other's lock is not touched");
  await rm(lockFile);
  await resume(execution);
  assert.equal(existsSync(lockFile), false);
  await refusal(resume(execution), /is already concluida/);
  assert.equal(existsSync(lockFile), false, "the refusal also releases the lock");
});

test("refuses when an adapter or reviewer is missing, before changing the record", async () => {
  const execution = await firstRun([writerPart("a", { revisar: true })], { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  const before = await readRecord(execution.pasta);
  await refusal(
    resumeExecution({
      id: execution.id, raizDoRepo: execution.repo.raiz, pastaTemporaria: execution.repo.pastaTemporaria, executionsFolder: execution.repo.executionsFolder,
      montar: async () => ({ adaptadores: { gemini: async () => {} } }),
    }),
    /no reviewer was configured/,
  );
  assert.deepEqual(await readRecord(execution.pasta), before);
});

test("a write that fails in the middle of the resume closes the record as an infrastructure error, and the next resume finishes", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { lanca: "caiu" } } });
  let calls = 0;
  const writeThatFailsThreeTimes = async (...args) => {
    calls++;
    if (calls >= 2 && calls <= 4) throw new Error("disco cheio");
    return writeRecord(...args);
  };
  const { result, record, fake } = await resume(execution, { gravar: writeThatFailsThreeTimes });
  assert.equal(result.situacao, "incompleta");
  assert.equal(result.codigo, 1);
  assert.match(record.motivo, /infrastructure error: disco cheio/);
  assert.equal(record.retomadas.length, 1);
  assert.deepEqual(fake.estado.chamadas, []);
  const next = await resume(execution, { roteiro: { b: { arquivos: { "b/y.txt": "2" } } } });
  assert.equal(next.result.codigo, 0);
  assert.equal(next.record.retomadas.length, 2);
  assert.deepEqual(next.fake.estado.chamadas, ["b"]);
});

test("interruption during the resume closes as interrompida, and the next resume finishes", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { roteiro: { b: { lanca: "caiu" } } });
  const controller = new AbortController();
  const interrompida = await resume(execution, { roteiro: { b: { aoRodar: () => { controller.abort(); throw new Error("abortado"); } } }, sinal: controller.signal });
  assert.equal(interrompida.result.situacao, "interrompida");
  assert.equal(interrompida.result.codigo, 1);
  assert.equal(interrompida.states.b, "falhou");
  const next = await resume(execution, { roteiro: { b: { arquivos: { "b/y.txt": "2" } } } });
  assert.equal(next.result.codigo, 0);
  assert.equal(next.record.retomadas[1].situacaoAnterior, "interrompida");
});

test("dependent on an aguardando-revisao part, without --refazer, stays bloqueada and nothing runs", async () => {
  const execution = await firstRun([writerPart("a", { revisar: true }), writerPart("b", { dependeDe: ["a"] })], { roteiro: { a: { arquivos: { "a/x.txt": "1" } } } });
  const { states, fake, result } = await resume(execution);
  assert.deepEqual(states, { a: "aguardando-revisao", b: "bloqueada" });
  assert.deepEqual(fake.estado.chamadas, []);
  assert.equal(result.codigo, 1);
});

test("a read-only part, dead while rodando, runs again: there is no merge that proves the outcome", async () => {
  const execution = await firstRun([readerPart("a"), writerPart("b")], { roteiro: { b: { lanca: "caiu" } } });
  await asDeadProcess(execution, (part) => { if (part.id === "a") part.estado = "rodando"; });
  const { states, fake, result } = await resume(execution, { roteiro: { b: { arquivos: { "b/y.txt": "2" } } } });
  assert.deepEqual(states, { a: "pronta", b: "pronta" });
  assert.deepEqual([...fake.estado.chamadas].sort(), ["a", "b"]);
  assert.equal(result.codigo, 0);
});

test("two resumes in sequence: both stay in the record, with each one's previous situation, and the notes do not repeat", async () => {
  const execution = await firstRun([writerPart("a", { arquivos: ["a/"] }), writerPart("b")], { roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { lanca: "caiu" } } });
  const first = await resume(execution, { roteiro: { b: { lanca: "caiu de novo" } } });
  assert.equal(first.result.codigo, 1);
  const { result, record } = await resume(execution, { roteiro: { b: { arquivos: { "b/y.txt": "2" } } } });
  assert.equal(result.codigo, 0);
  assert.deepEqual(record.retomadas.map((resumption) => resumption.situacaoAnterior), ["incompleta", "incompleta"]);
  assert.equal(new Set(record.notas).size, record.notas.length);
});

test("the notes from the previous round stay in the record after the resume", async () => {
  const execution = await firstRun([writerPart("a", { revisar: true }), writerPart("b")], { roteiro: { a: { arquivos: { "a/x.txt": "1" } }, b: { lanca: "caiu" } } });
  const previous = (await readRecord(execution.pasta)).notas;
  assert.ok(previous.length > 0, "the first record has the note about the kept worktree");
  const { record } = await resume(execution);
  for (const note of previous.filter((note) => note.startsWith("a:"))) assert.ok(record.notas.includes(note));
});
