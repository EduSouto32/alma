import assert from "node:assert/strict";
import { test } from "node:test";
import { quotaExitDecision } from "./quotaExitDecision.mjs";
import { ExecutionError } from "./executionError.mjs";

test("reads the decision from the 'Decisão:' line of the cota.mjs output", () => {
  const output = "Claude (default): 5h 10%, semana 20%\nGemini: 5h 90%, semana 5%\nDecisão: gemini-no-limite — poupe o Gemini.\n";
  assert.equal(quotaExitDecision(output), "gemini-no-limite");
});

test("output without a known decision becomes an error, never 'normal' by default", () => {
  assert.throws(() => quotaExitDecision(""), ExecutionError);
  assert.throws(() => quotaExitDecision("Decisão: outra-coisa"), ExecutionError);
});
