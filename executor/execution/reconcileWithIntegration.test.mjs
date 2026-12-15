import assert from "node:assert/strict";
import { test } from "node:test";
import { ExecutionError } from "./executionError.mjs";
import { planReconciliation } from "./reconcileWithIntegration.mjs";

const parts = (...pairs) => pairs.map(([id, state]) => ({ id, state }));

test("a merged part that is not ready becomes ready; running without a merge becomes failed; the rest stays", () => {
  const changes = planReconciliation(
    parts(["a", "failed"], ["b", "running"], ["c", "awaiting-review"], ["d", "pending"], ["e", "done"], ["f", "running"]),
    new Set(["a", "c", "e", "f"]),
  );
  assert.deepEqual([...changes], [["a", "done"], ["b", "failed"], ["c", "done"], ["f", "done"]]);
});

test("a pending or blocked part with a merge is an inconsistent record", () => {
  for (const state of ["pending", "blocked"]) {
    assert.throws(() => planReconciliation(parts(["a", state]), new Set(["a"])), (error) => error instanceof ExecutionError && /inconsistent/.test(error.message));
  }
});
