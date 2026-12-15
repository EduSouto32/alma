import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanWithWarning } from "./cleanWithWarning.mjs";

test("a successful cleanup warns nothing", async () => {
  const warnings = [];
  await cleanWithWarning(async () => {}, (line) => warnings.push(line));
  assert.deepEqual(warnings, []);
});

test("a failing cleanup only warns, with the cause, and does not throw", async () => {
  const warnings = [];
  await cleanWithWarning(async () => { throw new Error("EBUSY"); }, (line) => warnings.push(line));
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /^Warning:.*EBUSY/);
});
