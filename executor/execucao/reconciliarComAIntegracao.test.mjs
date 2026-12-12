import assert from "node:assert/strict";
import { test } from "node:test";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { planejarReconciliacao } from "./reconciliarComAIntegracao.mjs";

const partes = (...pares) => pares.map(([id, estado]) => ({ id, estado }));

test("parte juntada e não pronta vira pronta; rodando sem junção vira falhou; o resto fica", () => {
  const mudancas = planejarReconciliacao(
    partes(["a", "falhou"], ["b", "rodando"], ["c", "aguardando-revisao"], ["d", "pendente"], ["e", "pronta"], ["f", "rodando"]),
    new Set(["a", "c", "e", "f"]),
  );
  assert.deepEqual([...mudancas], [["a", "pronta"], ["b", "falhou"], ["c", "pronta"], ["f", "pronta"]]);
});

test("parte pendente ou bloqueada com junção é registro inconsistente", () => {
  for (const estado of ["pendente", "bloqueada"]) {
    assert.throws(() => planejarReconciliacao(partes(["a", estado]), new Set(["a"])), (erro) => erro instanceof ErroDeExecucao && /inconsistente/.test(erro.message));
  }
});
