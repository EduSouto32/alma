import assert from "node:assert/strict";
import { test } from "node:test";
import { describeReview } from "./describeReview.mjs";

test("traz o veredito, cada achado com arquivo:linha, a observação marcada e o que não foi conferido", () => {
  const texto = describeReview("revisão", {
    veredito: "FALHOU",
    achados: [
      { arquivo: "a/x.js", linha: 7, defeito: "sem validar", correcao: "validar", bloqueia: true },
      { arquivo: "a/y.js", linha: null, defeito: "nome ruim", correcao: "renomear", bloqueia: false },
    ],
    naoConferido: "concorrência",
  });
  assert.equal(texto, "revisão: FALHOU\n- a/x.js:7 sem validar\n- observação: a/y.js nome ruim\nnão conferido: concorrência");
});

test("sem achados e sem o que não foi conferido, só o veredito", () => {
  assert.equal(describeReview("re-revisão", { veredito: "PASSOU", achados: [], naoConferido: "  " }), "re-revisão: PASSOU");
});
