import assert from "node:assert/strict";
import { test } from "node:test";
import { partesBloqueadasPorDependencia } from "./partesBloqueadasPorDependencia.mjs";

const partes = [{ id: "a" }, { id: "b", dependeDe: ["a"] }, { id: "c", dependeDe: ["a", "b"] }, { id: "d" }];

test("bloqueia quem depende de parte que não ficou pronta, citando o estado dela", () => {
  const estados = new Map([["a", "pronta"], ["b", "aguardando-revisao"]]);
  assert.deepEqual(partesBloqueadasPorDependencia(["c"], partes, estados), [
    { id: "c", motivo: 'depende de "b" (aguardando-revisao), que não ficou pronta' },
  ]);
});

test("não bloqueia quem não tem dependência nem quem depende só de partes prontas", () => {
  const estados = new Map([["a", "pronta"]]);
  assert.deepEqual(partesBloqueadasPorDependencia(["b", "d"], partes, estados), []);
});

test("dependência só pendente não bloqueia; falha ou bloqueio junto com pendente bloqueia", () => {
  assert.deepEqual(partesBloqueadasPorDependencia(["b"], partes, new Map([["a", "pendente"]])), []);
  assert.deepEqual(partesBloqueadasPorDependencia(["c"], partes, new Map([["a", "pendente"], ["b", "falhou"]])), [
    { id: "c", motivo: 'depende de "b" (falhou), que não ficou pronta' },
  ]);
});
