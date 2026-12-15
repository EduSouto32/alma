import assert from "node:assert/strict";
import { test } from "node:test";
import { ExecutionError } from "./executionError.mjs";
import { planReconciliation } from "./reconcileWithIntegration.mjs";

const partes = (...pares) => pares.map(([id, estado]) => ({ id, estado }));

test("parte juntada e não pronta vira pronta; rodando sem junção vira falhou; o resto fica", () => {
  const mudancas = planReconciliation(
    partes(["a", "falhou"], ["b", "rodando"], ["c", "aguardando-revisao"], ["d", "pendente"], ["e", "pronta"], ["f", "rodando"]),
    new Set(["a", "c", "e", "f"]),
  );
  assert.deepEqual([...mudancas], [["a", "pronta"], ["b", "falhou"], ["c", "pronta"], ["f", "pronta"]]);
});

test("parte pendente ou bloqueada com junção é registro inconsistente", () => {
  for (const estado of ["pendente", "bloqueada"]) {
    assert.throws(() => planReconciliation(partes(["a", estado]), new Set(["a"])), (erro) => erro instanceof ExecutionError && /inconsistente/.test(erro.message));
  }
});
