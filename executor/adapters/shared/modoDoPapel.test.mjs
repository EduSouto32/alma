import assert from "node:assert/strict";
import { test } from "node:test";
import { modoDoPapel } from "./modoDoPapel.mjs";

test("papel que não escreve é leitura e o que escreve é implementação", () => {
  assert.equal(modoDoPapel("explorar"), "leitura");
  for (const papel of ["front", "mecanico", "regra", "testes-de-dados"]) assert.equal(modoDoPapel(papel), "implementacao");
});

test("papel desconhecido é erro", () => {
  assert.throws(() => modoDoPapel("inexistente"), /papel desconhecido/);
});
