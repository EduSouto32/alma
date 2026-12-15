import assert from "node:assert/strict";
import { test } from "node:test";
import { WorktreeError } from "./worktreeError.mjs";
import { integrationBranchName } from "./integrationBranchName.mjs";

test("fica dentro de soul-agents/<execucao>/ para não conflitar com as branches das partes", () => {
  assert.equal(integrationBranchName("exec-1"), "soul-agents/exec-1/_integracao");
});

test("nunca casa com um id de parte", () => {
  const nome = integrationBranchName("exec-1").split("/").pop();
  assert.equal(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(nome), false);
});

test("recusa execução com id inválido", () => {
  for (const ruim of ["", "A", "a/b", "-x", undefined]) {
    assert.throws(() => integrationBranchName(ruim), WorktreeError);
  }
});
