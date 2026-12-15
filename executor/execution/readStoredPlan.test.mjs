import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { ExecutionError } from "./executionError.mjs";
import { readStoredPlan } from "./readStoredPlan.mjs";
import { writerPart, readerPart, testPlan } from "./executionForTest.mjs";

let folder;
before(async () => { folder = await mkdtemp(path.join(tmpdir(), "stored-plan-")); });
after(() => rm(folder, { recursive: true, force: true }));

const parts = [writerPart("a"), readerPart("b")];
const recordOf = (plan) => ({
  id: "x", objetivo: plan.objetivo, check: plan.check,
  partes: plan.partes.map((parte) => ({ id: parte.id, papel: parte.papel })),
});
const store = (plan) => writeFile(path.join(folder, "plano.json"), JSON.stringify(plan));
const refuses = (promise, pattern) => assert.rejects(promise, (error) => error instanceof ExecutionError && pattern.test(error.message));

test("returns the plan and the waves when it matches the record", async () => {
  const plan = testPlan(parts);
  await store(plan);
  const read = await readStoredPlan(folder, recordOf(plan));
  assert.deepEqual(read.plano, plan);
  assert.deepEqual(read.ondas, [["a", "b"]]);
});

test("refuses when there is no plan.json", async () => {
  const empty = await mkdtemp(path.join(tmpdir(), "no-plan-"));
  await refuses(readStoredPlan(empty, recordOf(testPlan(parts))), /has no plano\.json/);
  await rm(empty, { recursive: true });
});

test("refuses an invalid stored plan", async () => {
  await writeFile(path.join(folder, "plano.json"), "{ quebrado");
  await refuses(readStoredPlan(folder, recordOf(testPlan(parts))), /is invalid/);
});

test("refuses when the objective or check diverge from the record", async () => {
  const plan = testPlan(parts);
  await store({ ...plan, objetivo: "Outro." });
  await refuses(readStoredPlan(folder, recordOf(plan)), /the objective is different/);
  await store({ ...plan, check: "node outro.mjs" });
  await refuses(readStoredPlan(folder, recordOf(plan)), /the check is different/);
});

test("refuses when ids or roles diverge from the record", async () => {
  const plan = testPlan(parts);
  await store(plan);
  const record = recordOf(plan);
  await refuses(readStoredPlan(folder, { ...record, partes: [record.partes[0]] }), /b is only in the plan/);
  await refuses(readStoredPlan(folder, { ...record, partes: [...record.partes, { id: "z", papel: "explorar" }] }), /z is only in the record/);
  await refuses(readStoredPlan(folder, { ...record, partes: [record.partes[0], { id: "b", papel: "mecanico" }] }), /b has role explorar in the plan and mecanico in the record/);
});
