import assert from "node:assert/strict";
import { test } from "node:test";
import { ErroDeWorktree } from "./erroDeWorktree.mjs";
import { nomeDaBranchDeIntegracao } from "./nomeDaBranchDeIntegracao.mjs";

test("fica dentro de alma/<execucao>/ para não conflitar com as branches das partes", () => {
  assert.equal(nomeDaBranchDeIntegracao("exec-1"), "alma/exec-1/_integracao");
});

test("nunca casa com um id de parte", () => {
  const nome = nomeDaBranchDeIntegracao("exec-1").split("/").pop();
  assert.equal(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(nome), false);
});

test("recusa execução com id inválido", () => {
  for (const ruim of ["", "A", "a/b", "-x", undefined]) {
    assert.throws(() => nomeDaBranchDeIntegracao(ruim), ErroDeWorktree);
  }
});
