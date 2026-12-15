import assert from "node:assert/strict";
import { test } from "node:test";
import { ExecutionError } from "./executionError.mjs";
import { stateExists, PART_STATES, STATE_TRANSITIONS, transitionState } from "./partState.mjs";

const TRANSICOES_ESPERADAS = {
  pendente: ["rodando", "bloqueada"],
  rodando: ["pronta", "falhou", "aguardando-revisao", "bloqueada"],
  pronta: [],
  falhou: ["rodando", "pendente", "pronta"],
  "aguardando-revisao": ["pronta", "rodando", "falhou", "pendente"],
  bloqueada: ["pendente", "rodando"],
};

test("permite exatamente as transições esperadas na tabela de estados", () => {
  assert.deepEqual(STATE_TRANSITIONS, TRANSICOES_ESPERADAS);
  for (const [atual, permitidos] of Object.entries(TRANSICOES_ESPERADAS)) {
    for (const proximo of permitidos) {
      assert.equal(transitionState(atual, proximo), proximo, `esperava permitir ${atual} → ${proximo}`);
    }
  }
});

test("percorre toda a tabela: permite as válidas e recusa as inválidas, citando os dois estados", () => {
  for (const atual of PART_STATES) {
    const permitidos = TRANSICOES_ESPERADAS[atual];
    for (const proximo of PART_STATES) {
      if (permitidos.includes(proximo)) {
        assert.equal(transitionState(atual, proximo), proximo);
        continue;
      }
      assert.throws(
        () => transitionState(atual, proximo),
        (erro) => erro instanceof ExecutionError && erro.message.includes(atual) && erro.message.includes(proximo),
        `esperava erro em ${atual} → ${proximo}`,
      );
    }
  }
});

test("recusa estados desconhecidos ou nomes de Object.prototype, citando os dois estados", () => {
  const pares = [
    ["desconhecido", "rodando"],
    ["pendente", "desconhecido"],
    ["toString", "rodando"],
    ["__proto__", "rodando"],
    ["", "rodando"],
    [null, "rodando"],
    ["pendente", undefined],
  ];
  for (const [atual, proximo] of pares) {
    assert.throws(
      () => transitionState(atual, proximo),
      (erro) => erro instanceof ExecutionError && erro.message.includes(String(atual)) && erro.message.includes(String(proximo)),
    );
  }
});

test("stateExists reconhece apenas os estados conhecidos", () => {
  for (const estado of PART_STATES) {
    assert.equal(stateExists(estado), true);
  }
  for (const invalido of ["desconhecido", "toString", "__proto__", "", null, undefined, 123]) {
    assert.equal(stateExists(invalido), false);
  }
});
