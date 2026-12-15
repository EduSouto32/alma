import assert from "node:assert/strict";
import { test } from "node:test";
import { partsBlockedByDependency } from "./partsBlockedByDependency.mjs";

const parts = [{ id: "a" }, { id: "b", dependeDe: ["a"] }, { id: "c", dependeDe: ["a", "b"] }, { id: "d" }];

test("blocks whoever depends on a part that did not become ready, citing its state", () => {
  const states = new Map([["a", "pronta"], ["b", "aguardando-revisao"]]);
  assert.deepEqual(partsBlockedByDependency(["c"], parts, states), [
    { id: "c", motivo: 'depends on "b" (aguardando-revisao), which did not become ready' },
  ]);
});

test("does not block whoever has no dependency nor whoever depends only on ready parts", () => {
  const states = new Map([["a", "pronta"]]);
  assert.deepEqual(partsBlockedByDependency(["b", "d"], parts, states), []);
});

test("a dependency that is only pending does not block; a failure or block together with pending does", () => {
  assert.deepEqual(partsBlockedByDependency(["b"], parts, new Map([["a", "pendente"]])), []);
  assert.deepEqual(partsBlockedByDependency(["c"], parts, new Map([["a", "pendente"], ["b", "falhou"]])), [
    { id: "c", motivo: 'depends on "b" (falhou), which did not become ready' },
  ]);
});
