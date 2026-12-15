import assert from "node:assert/strict";
import { test } from "node:test";
import { invalidResponseReason } from "./responseSchema.mjs";

test("resposta no formato do esquema não tem motivo de recusa", () => {
  assert.equal(invalidResponseReason({ status: "BLOQUEADO", resumo: "r", pendente: "" }), null);
});

test("ausente, nula, lista ou texto: falta o structured_output", () => {
  for (const valor of [undefined, null, [], "x"]) assert.match(invalidResponseReason(valor), /falta o structured_output/);
});

test("status fora do enum e campos que não são texto têm motivo", () => {
  assert.match(invalidResponseReason({ status: "OK", resumo: "r", pendente: "" }), /status inválido: "OK"/);
  assert.match(invalidResponseReason({ status: "PRONTO", resumo: 1, pendente: "" }), /precisam ser texto/);
  assert.match(invalidResponseReason({ status: "PRONTO", resumo: "r" }), /precisam ser texto/);
});
