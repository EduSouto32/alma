import assert from "node:assert/strict";
import { test } from "node:test";
import { partsBlockedByDependency } from "./partsBlockedByDependency.mjs";

const parts = [{ id: "a" }, { id: "b", dependsOn: ["a"] }, { id: "c", dependsOn: ["a", "b"] }, { id: "d" }];

test("blocks whoever depends on a part that did not become ready, citing its state", () => {
  const states = new Map([["a", "done"], ["b", "awaiting-review"]]);
  assert.deepEqual(partsBlockedByDependency(["c"], parts, states), [
    { id: "c", reason: 'depends on "b" (awaiting-review), which did not become ready' },
  ]);
});

test("does not block whoever has no dependency nor whoever depends only on ready parts", () => {
  const states = new Map([["a", "done"]]);
  assert.deepEqual(partsBlockedByDependency(["b", "d"], parts, states), []);
});

test("a dependency that is only pending does not block; a failure or block together with pending does", () => {
  assert.deepEqual(partsBlockedByDependency(["b"], parts, new Map([["a", "pending"]])), []);
  assert.deepEqual(partsBlockedByDependency(["c"], parts, new Map([["a", "pending"], ["b", "failed"]])), [
    { id: "c", reason: 'depends on "b" (failed), which did not become ready' },
  ]);
});
