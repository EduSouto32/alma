import assert from "node:assert/strict";
import { test } from "node:test";
import { AGY_MODEL } from "./agyModels.mjs";
import { AGY_MODE } from "./agyModes.mjs";

test("leitura roda no Hydrogen e implementação no Neon", () => {
  assert.deepEqual(AGY_MODEL, { leitura: "gemini-4-hydrogen-high", implementacao: "gemini-4-neon-high" });
});

test("todo modo do agy tem um modelo", () => {
  assert.deepEqual(Object.keys(AGY_MODEL).sort(), Object.keys(AGY_MODE).sort());
});
