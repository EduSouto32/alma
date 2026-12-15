import assert from "node:assert/strict";
import { test } from "node:test";
import { partsDeferredByDependency } from "./partsDeferredByDependency.mjs";

const parts = [{ id: "a" }, { id: "b", dependsOn: ["a"] }, { id: "c", dependsOn: ["a", "d"] }, { id: "d" }];

test("defers whoever depends on a pending part", () => {
  const states = new Map([["a", "pending"], ["d", "done"]]);
  assert.deepEqual(partsDeferredByDependency(["b", "c"], parts, states), [
    { id: "b", reason: 'waits for "a", pending because of the quota' },
    { id: "c", reason: 'waits for "a", pending because of the quota' },
  ]);
});

test("does not defer whoever has no dependency nor whoever depends only on ready parts", () => {
  const states = new Map([["a", "done"], ["d", "done"]]);
  assert.deepEqual(partsDeferredByDependency(["b", "c", "d"], parts, states), []);
});
