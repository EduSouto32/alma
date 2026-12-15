import assert from "node:assert/strict";
import { test } from "node:test";
import { motivoDaRevisaoInvalida } from "./motivoDaRevisaoInvalida.mjs";

const achado = { arquivo: "a.js", linha: 3, defeito: "d", correcao: "c", bloqueia: true };
const observacao = { ...achado, bloqueia: false };
const ok = (trocas) => ({ veredito: "PASSOU", achados: [], naoConferido: "", ...trocas });

test("respostas válidas: PASSOU com observações, FALHOU com um que bloqueia e observações, NAO_PROVADO com qualquer", () => {
  assert.equal(motivoDaRevisaoInvalida(ok()), null);
  assert.equal(motivoDaRevisaoInvalida(ok({ achados: [observacao] })), null);
  assert.equal(motivoDaRevisaoInvalida(ok({ veredito: "FALHOU", achados: [observacao, { ...achado, linha: null }] })), null);
  assert.equal(motivoDaRevisaoInvalida(ok({ veredito: "NAO_PROVADO", naoConferido: "faltou", achados: [achado] })), null);
});

test("FALHOU sem achado, ou só com observações, é inválido", () => {
  assert.match(motivoDaRevisaoInvalida(ok({ veredito: "FALHOU" })), /nenhum achado bloqueia/);
  assert.match(motivoDaRevisaoInvalida(ok({ veredito: "FALHOU", achados: [observacao] })), /nenhum achado bloqueia/);
});

test("PASSOU com achado que bloqueia é inválido", () => {
  assert.match(motivoDaRevisaoInvalida(ok({ achados: [observacao, achado] })), /PASSOU.*bloqueia/);
});

test("não objeto, veredito fora do enum, achados que não é lista e naoConferido que não é texto são inválidos", () => {
  for (const valor of [null, undefined, [], "x"]) assert.match(motivoDaRevisaoInvalida(valor), /não é um objeto/);
  assert.match(motivoDaRevisaoInvalida(ok({ veredito: "OK" })), /veredito inválido: "OK"/);
  assert.match(motivoDaRevisaoInvalida(ok({ achados: "x" })), /achados/);
  assert.match(motivoDaRevisaoInvalida(ok({ naoConferido: 1 })), /naoConferido/);
});

test("achado malformado diz qual é; linha é inteiro de 1 em diante ou null; bloqueia é booleano", () => {
  assert.match(motivoDaRevisaoInvalida(ok({ achados: [observacao, null] })), /achado 1: não é um objeto/);
  assert.match(motivoDaRevisaoInvalida(ok({ achados: [{ ...observacao, defeito: 1 }] })), /achado 0: arquivo, defeito e correcao/);
  for (const linha of [0, -1, 1.5, "3", undefined]) assert.match(motivoDaRevisaoInvalida(ok({ achados: [{ ...observacao, linha }] })), /linha/, String(linha));
  for (const bloqueia of [undefined, "true", 1, null]) assert.match(motivoDaRevisaoInvalida(ok({ achados: [{ ...observacao, bloqueia }] })), /bloqueia/, String(bloqueia));
});
