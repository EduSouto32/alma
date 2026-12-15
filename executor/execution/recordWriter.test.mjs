import assert from "node:assert/strict";
import { test } from "node:test";
import { planForTest, partForTest } from "../plan/planForTest.mjs";
import { createRecordWriter } from "./recordWriter.mjs";
import { createExecutionRecord } from "./executionRecord.mjs";

const initialRecord = () =>
  createExecutionRecord({
    id: "20260105-030409-a1b2",
    plano: planForTest([partForTest("a"), partForTest("b")]),
    base: "abc",
    inicio: "2026-01-05T03:04:09Z",
  });
const agora = () => new Date("2026-01-05T03:05:00Z");
const noWait = async () => {};

function writerWith(writeFn, options = {}) {
  return createRecordWriter({ pasta: "pasta", registro: initialRecord(), agora, gravar: writeFn, esperar: noWait, ...options });
}

test("mudarParte applies the transition, writes the new record and returns it in registro()", async () => {
  const written = [];
  const writer = writerWith(async (folder, record) => { written.push([folder, record]); });
  const after = await writer.mudarParte("a", "rodando", { log: "a.log" });
  assert.equal(after.partes[0].estado, "rodando");
  assert.equal(writer.registro(), after);
  assert.deepEqual(written, [["pasta", after]]);
});

test("acrescentar puts new fields in the record without touching the parts", async () => {
  const writer = writerWith(async () => {});
  const after = await writer.acrescentar({ situacao: "concluida" });
  assert.equal(after.situacao, "concluida");
  assert.equal(after.partes.length, 2);
});

test("writes requested together happen one at a time, in the order requested", async () => {
  const events = [];
  let concurrent = 0;
  let max = 0;
  const write = async (_folder, record) => {
    max = Math.max(max, ++concurrent);
    events.push(record.partes.map((parte) => parte.estado).join());
    await new Promise((resolve) => setTimeout(resolve, 20));
    concurrent--;
  };
  const writer = writerWith(write);
  await Promise.all([writer.mudarParte("a", "rodando"), writer.mudarParte("b", "rodando"), writer.mudarParte("a", "pronta")]);
  assert.equal(max, 1);
  assert.deepEqual(events, ["rodando,pendente", "rodando,rodando", "pronta,rodando"]);
});

test("a write that fails is tried again and counts once it passes", async () => {
  let calls = 0;
  const writer = writerWith(async () => { if (++calls < 3) throw new Error("travado"); });
  await writer.mudarParte("a", "rodando");
  assert.equal(calls, 3);
  assert.equal(writer.registro().partes[0].estado, "rodando");
});

test("without success in the attempts, the error propagates and the memory stays at the last record written", async () => {
  let calls = 0;
  const writer = writerWith(async () => { calls++; throw new Error("disco cheio"); }, { tentativas: 2 });
  const before = writer.registro();
  await assert.rejects(writer.mudarParte("a", "rodando"), /disco cheio/);
  assert.equal(calls, 2);
  assert.equal(writer.registro(), before);
});

test("a write that failed does not block the following ones in the queue", async () => {
  let fail = true;
  const writer = writerWith(async () => { if (fail) throw new Error("falhou"); }, { tentativas: 1 });
  await assert.rejects(writer.mudarParte("a", "rodando"));
  fail = false;
  await writer.mudarParte("a", "rodando");
  assert.equal(writer.registro().partes[0].estado, "rodando");
});

test("an invalid transition propagates without writing anything", async () => {
  const writer = writerWith(async () => assert.fail("should not write"));
  await assert.rejects(writer.mudarParte("a", "pronta"), /invalid state transition/);
});

test("anotarEspera writes the reason on the pending part and keeps it pending", async () => {
  const written = [];
  const writer = writerWith(async (folder, record) => { written.push(record); });
  const after = await writer.anotarEspera("a", "Gemini at the quota limit");
  assert.deepEqual([after.partes[0].estado, after.partes[0].resumo, after.partes[0].tentativas], ["pendente", "Gemini at the quota limit", 0]);
  assert.equal(written.length, 1);
});

test("mudarParte passes worktree and sha through to the record", async () => {
  const writer = writerWith(async () => {});
  const worktree = { pasta: "p", branch: "soul-agents/e/a", base: "abc", tentativa: 2 };
  await writer.mudarParte("a", "rodando", { log: "a.log", worktree });
  const after = await writer.mudarParte("a", "aguardando-revisao", { sha: "def" });
  assert.deepEqual([after.partes[0].worktree, after.partes[0].sha], [worktree, "def"]);
});

test("mudarParte passes executor and motivoDaTroca through to the record", async () => {
  const writer = writerWith(async () => {});
  await writer.mudarParte("a", "rodando", { executor: "implementer", motivoDaTroca: "gemini at the quota limit" });
  const after = await writer.mudarParte("a", "pronta");
  assert.deepEqual([after.partes[0].executor, after.partes[0].motivoDaTroca], ["implementer", "gemini at the quota limit"]);
});
