import assert from "node:assert/strict";
import { test } from "node:test";
import { MODO_DO_AGY, modoDoPapel } from "./modosDoAgy.mjs";

test("papel que não escreve é leitura e o que escreve é implementação", () => {
  assert.equal(modoDoPapel("explorar"), "leitura");
  for (const papel of ["front", "mecanico", "regra", "testes-de-dados"]) assert.equal(modoDoPapel(papel), "implementacao");
});

test("papel desconhecido é erro", () => {
  assert.throws(() => modoDoPapel("inexistente"), /papel desconhecido/);
});

test("nenhum modo usa o --mode auto", () => {
  assert.deepEqual(Object.values(MODO_DO_AGY).sort(), ["accept-edits", "plan"]);
});
