import assert from "node:assert/strict";
import { test } from "node:test";
import { invalidReviewReason } from "./invalidReviewReason.mjs";

const achado = { arquivo: "a.js", linha: 3, defeito: "d", correcao: "c", bloqueia: true };
const observacao = { ...achado, bloqueia: false };
const ok = (trocas) => ({ veredito: "PASSOU", achados: [], naoConferido: "", ...trocas });

test("respostas válidas: PASSOU com observações, FALHOU com um que bloqueia e observações, NAO_PROVADO com qualquer", () => {
  assert.equal(invalidReviewReason(ok()), null);
  assert.equal(invalidReviewReason(ok({ achados: [observacao] })), null);
  assert.equal(invalidReviewReason(ok({ veredito: "FALHOU", achados: [observacao, { ...achado, linha: null }] })), null);
  assert.equal(invalidReviewReason(ok({ veredito: "NAO_PROVADO", naoConferido: "faltou", achados: [achado] })), null);
});

test("FALHOU sem achado, ou só com observações, é inválido", () => {
  assert.match(invalidReviewReason(ok({ veredito: "FALHOU" })), /nenhum achado bloqueia/);
  assert.match(invalidReviewReason(ok({ veredito: "FALHOU", achados: [observacao] })), /nenhum achado bloqueia/);
});

test("PASSOU com achado que bloqueia é inválido", () => {
  assert.match(invalidReviewReason(ok({ achados: [observacao, achado] })), /PASSOU.*bloqueia/);
});

test("não objeto, veredito fora do enum, achados que não é lista e naoConferido que não é texto são inválidos", () => {
  for (const valor of [null, undefined, [], "x"]) assert.match(invalidReviewReason(valor), /não é um objeto/);
  assert.match(invalidReviewReason(ok({ veredito: "OK" })), /veredito inválido: "OK"/);
  assert.match(invalidReviewReason(ok({ achados: "x" })), /achados/);
  assert.match(invalidReviewReason(ok({ naoConferido: 1 })), /naoConferido/);
});

test("achado malformado diz qual é; linha é inteiro de 1 em diante ou null; bloqueia é booleano", () => {
  assert.match(invalidReviewReason(ok({ achados: [observacao, null] })), /achado 1: não é um objeto/);
  assert.match(invalidReviewReason(ok({ achados: [{ ...observacao, defeito: 1 }] })), /achado 0: arquivo, defeito e correcao/);
  for (const linha of [0, -1, 1.5, "3", undefined]) assert.match(invalidReviewReason(ok({ achados: [{ ...observacao, linha }] })), /linha/, String(linha));
  for (const bloqueia of [undefined, "true", 1, null]) assert.match(invalidReviewReason(ok({ achados: [{ ...observacao, bloqueia }] })), /bloqueia/, String(bloqueia));
});
