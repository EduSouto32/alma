import assert from "node:assert/strict";
import { test } from "node:test";
import { LIMITES_DE_TEXTO } from "./esquemaDaRevisao.mjs";
import { normalizarRevisao } from "./normalizarRevisao.mjs";

const achado = { arquivo: "a.js", linha: 2, defeito: "d", correcao: "c", bloqueia: true };

test("quebras de linha viram espaço e as pontas são aparadas", () => {
  const r = normalizarRevisao({ veredito: "FALHOU", achados: [{ ...achado, defeito: " a\n- b\r\n c ", arquivo: "x\ny" }], naoConferido: "p\nq" });
  assert.equal(r.achados[0].defeito, "a - b c");
  assert.equal(r.achados[0].arquivo, "x y");
  assert.equal(r.naoConferido, "p q");
});

test("no limite exato o texto fica; um caractere a mais é cortado com reticências, dentro do limite", () => {
  const exato = "a".repeat(LIMITES_DE_TEXTO.defeito);
  assert.equal(normalizarRevisao({ veredito: "FALHOU", achados: [{ ...achado, defeito: exato }], naoConferido: "" }).achados[0].defeito, exato);
  const cortado = normalizarRevisao({ veredito: "FALHOU", achados: [{ ...achado, defeito: exato + "b" }], naoConferido: "" }).achados[0].defeito;
  assert.equal(cortado.length, LIMITES_DE_TEXTO.defeito);
  assert.ok(cortado.endsWith("…"));
});

test("mantém linha, bloqueia e veredito", () => {
  const r = normalizarRevisao({ veredito: "FALHOU", achados: [{ ...achado, linha: null, bloqueia: false }], naoConferido: "" });
  assert.deepEqual([r.veredito, r.achados[0].linha, r.achados[0].bloqueia], ["FALHOU", null, false]);
});
