import assert from "node:assert/strict";
import { test } from "node:test";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { estadoExiste, ESTADOS_DA_PARTE, TRANSICOES_DE_ESTADO, transicionarEstado } from "./estadoDaParte.mjs";

const TRANSICOES_ESPERADAS = {
  pendente: ["rodando", "bloqueada"],
  rodando: ["pronta", "falhou", "aguardando-revisao", "bloqueada"],
  pronta: [],
  falhou: ["rodando", "pendente", "pronta"],
  "aguardando-revisao": ["pronta", "rodando", "falhou", "pendente"],
  bloqueada: ["pendente", "rodando"],
};

test("permite exatamente as transições esperadas na tabela de estados", () => {
  assert.deepEqual(TRANSICOES_DE_ESTADO, TRANSICOES_ESPERADAS);
  for (const [atual, permitidos] of Object.entries(TRANSICOES_ESPERADAS)) {
    for (const proximo of permitidos) {
      assert.equal(transicionarEstado(atual, proximo), proximo, `esperava permitir ${atual} → ${proximo}`);
    }
  }
});

test("percorre toda a tabela: permite as válidas e recusa as inválidas, citando os dois estados", () => {
  for (const atual of ESTADOS_DA_PARTE) {
    const permitidos = TRANSICOES_ESPERADAS[atual];
    for (const proximo of ESTADOS_DA_PARTE) {
      if (permitidos.includes(proximo)) {
        assert.equal(transicionarEstado(atual, proximo), proximo);
        continue;
      }
      assert.throws(
        () => transicionarEstado(atual, proximo),
        (erro) => erro instanceof ErroDeExecucao && erro.message.includes(atual) && erro.message.includes(proximo),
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
      () => transicionarEstado(atual, proximo),
      (erro) => erro instanceof ErroDeExecucao && erro.message.includes(String(atual)) && erro.message.includes(String(proximo)),
    );
  }
});

test("estadoExiste reconhece apenas os estados conhecidos", () => {
  for (const estado of ESTADOS_DA_PARTE) {
    assert.equal(estadoExiste(estado), true);
  }
  for (const invalido of ["desconhecido", "toString", "__proto__", "", null, undefined, 123]) {
    assert.equal(estadoExiste(invalido), false);
  }
});
