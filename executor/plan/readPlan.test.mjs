import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { readPlan } from "./readPlan.mjs";
import { planForTest } from "./planForTest.mjs";

const reading = (text) => async () => text;

test("reads and validates the example plan from disk", async () => {
  const result = await readPlan(fileURLToPath(new URL("./example.json", import.meta.url)));
  assert.equal(result.valid, true);
  assert.equal(result.plan.parts.length, 3);
});

test("accepts JSON with a BOM (PowerShell 5 writes it this way)", async () => {
  const result = await readPlan("p.json", reading("\uFEFF" + JSON.stringify(planForTest())));
  assert.equal(result.valid, true);
});

test("a file that does not exist becomes an error with the path", async () => {
  const result = await readPlan("missing/plan.json");
  assert.equal(result.valid, false);
  assert.equal(result.plan, null);
  assert.match(result.errors[0], /missing\/plan\.json: could not read \(ENOENT\)/);
});

test("broken JSON becomes an error with the path", async () => {
  const result = await readPlan("p.json", reading("{ format: 1"));
  assert.equal(result.valid, false);
  assert.match(result.errors[0], /p\.json: invalid JSON/);
});

test("an invalid plan does not return the plan, only the errors", async () => {
  const result = await readPlan("p.json", reading(JSON.stringify(planForTest([]))));
  assert.equal(result.plan, null);
  assert.match(result.errors[0], /at least one part/);
});
