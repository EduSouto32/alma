import assert from "node:assert/strict";
import { test } from "node:test";
import { partesAdiadasPorDependencia } from "./partesAdiadasPorDependencia.mjs";

const partes = [{ id: "a" }, { id: "b", dependeDe: ["a"] }, { id: "c", dependeDe: ["a", "d"] }, { id: "d" }];

test("adia quem depende de parte pendente", () => {
  const estados = new Map([["a", "pendente"], ["d", "pronta"]]);
  assert.deepEqual(partesAdiadasPorDependencia(["b", "c"], partes, estados), [
    { id: "b", motivo: 'espera "a", pendente pela cota' },
    { id: "c", motivo: 'espera "a", pendente pela cota' },
  ]);
});

test("não adia quem não tem dependência nem quem depende só de partes prontas", () => {
  const estados = new Map([["a", "pronta"], ["d", "pronta"]]);
  assert.deepEqual(partesAdiadasPorDependencia(["b", "c", "d"], partes, estados), []);
});
