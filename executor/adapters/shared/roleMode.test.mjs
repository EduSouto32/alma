import assert from "node:assert/strict";
import { test } from "node:test";
import { roleMode } from "./roleMode.mjs";

test("a role that does not write is reading, and one that writes is implementation", () => {
  assert.equal(roleMode("explorar"), "leitura");
  for (const role of ["front", "mecanico", "regra", "testes-de-dados"]) assert.equal(roleMode(role), "implementacao");
});

test("an unknown role is an error", () => {
  assert.throws(() => roleMode("inexistente"), /unknown role/);
});
