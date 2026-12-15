import assert from "node:assert/strict";
import { test } from "node:test";
import { motivoDaRespostaInvalida } from "./esquemaDaResposta.mjs";

test("resposta no formato do esquema não tem motivo de recusa", () => {
  assert.equal(motivoDaRespostaInvalida({ status: "BLOQUEADO", resumo: "r", pendente: "" }), null);
});

test("ausente, nula, lista ou texto: falta o structured_output", () => {
  for (const valor of [undefined, null, [], "x"]) assert.match(motivoDaRespostaInvalida(valor), /falta o structured_output/);
});

test("status fora do enum e campos que não são texto têm motivo", () => {
  assert.match(motivoDaRespostaInvalida({ status: "OK", resumo: "r", pendente: "" }), /status inválido: "OK"/);
  assert.match(motivoDaRespostaInvalida({ status: "PRONTO", resumo: 1, pendente: "" }), /precisam ser texto/);
  assert.match(motivoDaRespostaInvalida({ status: "PRONTO", resumo: "r" }), /precisam ser texto/);
});
