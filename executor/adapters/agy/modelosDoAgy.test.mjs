import assert from "node:assert/strict";
import { test } from "node:test";
import { MODELO_DO_AGY } from "./modelosDoAgy.mjs";
import { MODO_DO_AGY } from "./modosDoAgy.mjs";

test("leitura roda no Hydrogen e implementação no Neon", () => {
  assert.deepEqual(MODELO_DO_AGY, { leitura: "gemini-4-hydrogen-high", implementacao: "gemini-4-neon-high" });
});

test("todo modo do agy tem um modelo", () => {
  assert.deepEqual(Object.keys(MODELO_DO_AGY).sort(), Object.keys(MODO_DO_AGY).sort());
});
