import assert from "node:assert/strict";
import { test } from "node:test";
import { partsDeferredByDependency } from "./partsDeferredByDependency.mjs";

const parts = [{ id: "a" }, { id: "b", dependeDe: ["a"] }, { id: "c", dependeDe: ["a", "d"] }, { id: "d" }];

test("defers whoever depends on a pending part", () => {
  const states = new Map([["a", "pendente"], ["d", "pronta"]]);
  assert.deepEqual(partsDeferredByDependency(["b", "c"], parts, states), [
    { id: "b", motivo: 'waits for "a", pending because of the quota' },
    { id: "c", motivo: 'waits for "a", pending because of the quota' },
  ]);
});

test("does not defer whoever has no dependency nor whoever depends only on ready parts", () => {
  const states = new Map([["a", "pronta"], ["d", "pronta"]]);
  assert.deepEqual(partsDeferredByDependency(["b", "c", "d"], parts, states), []);
});
