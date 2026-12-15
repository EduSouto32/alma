import assert from "node:assert/strict";
import { test } from "node:test";
import { ExecutionError } from "./executionError.mjs";
import { planReconciliation } from "./reconcileWithIntegration.mjs";

const parts = (...pairs) => pairs.map(([id, estado]) => ({ id, estado }));

test("a merged part that is not ready becomes ready; running without a merge becomes failed; the rest stays", () => {
  const changes = planReconciliation(
    parts(["a", "falhou"], ["b", "rodando"], ["c", "aguardando-revisao"], ["d", "pendente"], ["e", "pronta"], ["f", "rodando"]),
    new Set(["a", "c", "e", "f"]),
  );
  assert.deepEqual([...changes], [["a", "pronta"], ["b", "falhou"], ["c", "pronta"], ["f", "pronta"]]);
});

test("a pending or blocked part with a merge is an inconsistent record", () => {
  for (const estado of ["pendente", "bloqueada"]) {
    assert.throws(() => planReconciliation(parts(["a", estado]), new Set(["a"])), (error) => error instanceof ExecutionError && /inconsistent/.test(error.message));
  }
});
