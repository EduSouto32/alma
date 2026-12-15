import assert from "node:assert/strict";
import { test } from "node:test";
import { executorsWithoutAdapter } from "./executorsWithoutAdapter.mjs";

const plan = { parts: [{ id: "a", role: "front" }, { id: "b", role: "rule" }, { id: "c", role: "data-tests" }] };

test("points to each part whose executor has no adapter", () => {
  const errors = executorsWithoutAdapter(plan, ["gemini"]);
  assert.equal(errors.length, 2);
  assert.match(errors[0], /"b".*implementer/);
  assert.match(errors[1], /"c".*tester/);
});

test("a reserve without an adapter is not an error: only the main executor is charged", () => {
  const withReserve = { parts: [{ id: "a", role: "explore" }, { id: "b", role: "front" }, { id: "c", role: "mechanical" }] };
  assert.deepEqual(executorsWithoutAdapter(withReserve, ["gemini"]), []);
});

test("no error when every executor has an adapter", () => {
  assert.deepEqual(executorsWithoutAdapter(plan, ["gemini", "implementer", "tester"]), []);
});
