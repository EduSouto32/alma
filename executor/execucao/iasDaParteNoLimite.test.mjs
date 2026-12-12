import assert from "node:assert/strict";
import { test } from "node:test";
import { iasDaParteNoLimite } from "./iasDaParteNoLimite.mjs";

const doGemini = { papel: "mecanico" };
const doClaude = { papel: "regra", revisar: true };

test("cota normal ou decisão desconhecida: nenhuma parte está no limite", () => {
  assert.deepEqual(iasDaParteNoLimite("normal", doGemini), []);
  assert.deepEqual(iasDaParteNoLimite("normal", doClaude), []);
  assert.deepEqual(iasDaParteNoLimite("outra-coisa", doGemini), []);
});

test("parte do gemini usa a cota do Gemini e não a do Claude", () => {
  assert.deepEqual(iasDaParteNoLimite("gemini-no-limite", doGemini), ["Gemini"]);
  assert.deepEqual(iasDaParteNoLimite("claude-no-limite", doGemini), []);
});

test("implementador, testador, explorador e revisor usam a cota do Claude", () => {
  for (const papel of ["regra", "testes-de-dados"]) {
    assert.deepEqual(iasDaParteNoLimite("claude-no-limite", { papel, revisar: true }), ["Claude"]);
    assert.deepEqual(iasDaParteNoLimite("gemini-no-limite", { papel, revisar: true }), []);
  }
});

test("parte do gemini com revisar: true também precisa do Claude", () => {
  const comRevisao = { papel: "mecanico", revisar: true };
  assert.deepEqual(iasDaParteNoLimite("claude-no-limite", comRevisao), ["Claude"]);
  assert.deepEqual(iasDaParteNoLimite("gemini-no-limite", comRevisao), ["Gemini"]);
});

test("os dois no limite: lista só as IAs que a parte usa", () => {
  assert.deepEqual(iasDaParteNoLimite("os-dois-no-limite", doGemini), ["Gemini"]);
  assert.deepEqual(iasDaParteNoLimite("os-dois-no-limite", doClaude), ["Claude"]);
  assert.deepEqual(iasDaParteNoLimite("os-dois-no-limite", { papel: "mecanico", revisar: true }), ["Gemini", "Claude"]);
});
