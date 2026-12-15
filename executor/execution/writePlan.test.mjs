import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { planForTest } from "../plan/planForTest.mjs";
import { ExecutionError } from "./executionError.mjs";
import { PLAN_FILE, writePlan } from "./writePlan.mjs";

let raiz;
before(async () => { raiz = await mkdtemp(path.join(tmpdir(), "soul-agents-gravar-plano-")); });
after(() => rm(raiz, { recursive: true, force: true, maxRetries: 3 }));

test("grava <pasta>/plano.json criando a pasta, sem deixar temporário", async () => {
  const pasta = path.join(raiz, "nova", "exec-1");
  const plano = planForTest();
  const destino = await writePlan(pasta, plano);
  assert.equal(destino, path.join(pasta, PLAN_FILE));
  assert.deepEqual(await readdir(pasta), [PLAN_FILE]);
  assert.deepEqual(JSON.parse(await readFile(destino, "utf8")), plano);
});

test("recusa pasta vazia e plano que não é objeto, nomeando o plano", async () => {
  await assert.rejects(writePlan("", planForTest()), (e) => e instanceof ExecutionError && /pasta inválida/.test(e.message));
  for (const invalido of [null, [], "texto", undefined]) {
    await assert.rejects(writePlan(raiz, invalido), (e) => e instanceof ExecutionError && /plano inválido/.test(e.message));
  }
});
