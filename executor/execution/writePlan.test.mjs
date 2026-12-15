import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { planForTest } from "../plan/planForTest.mjs";
import { ExecutionError } from "./executionError.mjs";
import { PLAN_FILE, writePlan } from "./writePlan.mjs";

let root;
before(async () => { root = await mkdtemp(path.join(tmpdir(), "soul-agents-write-plan-")); });
after(() => rm(root, { recursive: true, force: true, maxRetries: 3 }));

test("writes <folder>/plano.json creating the folder, leaving no temporary file", async () => {
  const folder = path.join(root, "nova", "exec-1");
  const plan = planForTest();
  const destination = await writePlan(folder, plan);
  assert.equal(destination, path.join(folder, PLAN_FILE));
  assert.deepEqual(await readdir(folder), [PLAN_FILE]);
  assert.deepEqual(JSON.parse(await readFile(destination, "utf8")), plan);
});

test("refuses an empty folder and a plan that is not an object, naming the plan", async () => {
  await assert.rejects(writePlan("", planForTest()), (e) => e instanceof ExecutionError && /invalid folder/.test(e.message));
  for (const invalid of [null, [], "texto", undefined]) {
    await assert.rejects(writePlan(root, invalid), (e) => e instanceof ExecutionError && /invalid plan/.test(e.message));
  }
});
