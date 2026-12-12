import assert from "node:assert/strict";
import { test } from "node:test";
import { MODO_DO_AGY } from "./modosDoAgy.mjs";

test("nenhum modo usa o --mode auto", () => {
  assert.deepEqual(Object.values(MODO_DO_AGY).sort(), ["accept-edits", "plan"]);
});
