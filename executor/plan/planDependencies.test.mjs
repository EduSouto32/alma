import assert from "node:assert/strict";
import { test } from "node:test";
import { findCycle, antecessores, planWaves, canRunTogether } from "./planDependencies.mjs";

const part = (id, ...dependeDe) => ({ id, dependeDe });

test("with no dependency, everything falls into the first wave, in the order written", () => {
  assert.deepEqual(planWaves([part("b"), part("a")]), [["b", "a"]]);
});

test("each part enters the wave after the latest one it waits for", () => {
  const parts = [part("d", "b", "c"), part("a"), part("b", "a"), part("c")];
  assert.deepEqual(planWaves(parts), [["a", "c"], ["b"], ["d"]]);
});

test("finds a direct and an indirect cycle, and returns the closed path", () => {
  assert.deepEqual(findCycle([part("a", "b"), part("b", "a")]), ["a", "b", "a"]);
  assert.deepEqual(findCycle([part("x"), part("a", "b"), part("b", "c"), part("c", "a")]), ["a", "b", "c", "a"]);
  assert.equal(findCycle([part("a"), part("b", "a"), part("c", "a", "b")]), null);
});

test("ancestors include the indirect ones", () => {
  const map = antecessores([part("a"), part("b", "a"), part("c", "b")]);
  assert.deepEqual([...map.get("c")].sort(), ["a", "b"]);
  assert.deepEqual([...map.get("a")], []);
});

test("only the ones that do not wait for each other, not even indirectly, can run together", () => {
  const map = antecessores([part("a"), part("b", "a"), part("c", "b"), part("d")]);
  assert.equal(canRunTogether("a", "c", map), false);
  assert.equal(canRunTogether("c", "a", map), false);
  assert.equal(canRunTogether("c", "d", map), true);
  assert.equal(canRunTogether("a", "a", map), false);
});
