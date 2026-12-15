import assert from "node:assert/strict";
import { test } from "node:test";
import { roleMode } from "./roleMode.mjs";

test("papel que não escreve é leitura e o que escreve é implementação", () => {
  assert.equal(roleMode("explorar"), "leitura");
  for (const papel of ["front", "mecanico", "regra", "testes-de-dados"]) assert.equal(roleMode(papel), "implementacao");
});

test("papel desconhecido é erro", () => {
  assert.throws(() => roleMode("inexistente"), /papel desconhecido/);
});
