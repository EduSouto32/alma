import assert from "node:assert/strict";
import { test } from "node:test";
import { quotaExitDecision } from "./quotaExitDecision.mjs";
import { ExecutionError } from "./executionError.mjs";

test("reads the decision from the 'Decision:' line of the quota.mjs output", () => {
  const output = "Claude (default): 5h 10%, week 20%\nGemini: 5h 90%, week 5%\nDecision: gemini-at-limit — spare Gemini.\n";
  assert.equal(quotaExitDecision(output), "gemini-at-limit");
});

test("output without a known decision becomes an error, never 'normal' by default", () => {
  assert.throws(() => quotaExitDecision(""), ExecutionError);
  assert.throws(() => quotaExitDecision("Decision: something-else"), ExecutionError);
});
