import assert from "node:assert/strict";
import { test } from "node:test";
import { geminiNoLimite } from "./geminiNoLimite.mjs";

test("só as decisões em que o Gemini está no limite contam", () => {
  assert.equal(geminiNoLimite("gemini-no-limite"), true);
  assert.equal(geminiNoLimite("os-dois-no-limite"), true);
  assert.equal(geminiNoLimite("claude-no-limite"), false);
  assert.equal(geminiNoLimite("normal"), false);
});
