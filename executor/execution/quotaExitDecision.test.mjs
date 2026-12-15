import assert from "node:assert/strict";
import { test } from "node:test";
import { quotaExitDecision } from "./quotaExitDecision.mjs";
import { ExecutionError } from "./executionError.mjs";

test("lê a decisão da linha 'Decisão:' da saída do cota.mjs", () => {
  const saida = "Claude (default): 5h 10%, semana 20%\nGemini: 5h 90%, semana 5%\nDecisão: gemini-no-limite — poupe o Gemini.\n";
  assert.equal(quotaExitDecision(saida), "gemini-no-limite");
});

test("saída sem decisão conhecida vira erro, nunca 'normal' por omissão", () => {
  assert.throws(() => quotaExitDecision(""), ExecutionError);
  assert.throws(() => quotaExitDecision("Decisão: outra-coisa"), ExecutionError);
});
