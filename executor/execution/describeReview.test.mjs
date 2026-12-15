import assert from "node:assert/strict";
import { test } from "node:test";
import { describeReview } from "./describeReview.mjs";

test("brings the verdict, each finding with file:line, the observation marked, and what was not checked", () => {
  const texto = describeReview("review", {
    veredito: "FALHOU",
    achados: [
      { arquivo: "a/x.js", linha: 7, defeito: "sem validar", correcao: "validar", bloqueia: true },
      { arquivo: "a/y.js", linha: null, defeito: "nome ruim", correcao: "renomear", bloqueia: false },
    ],
    naoConferido: "concorrência",
  });
  assert.equal(texto, "review: FALHOU\n- a/x.js:7 sem validar\n- observation: a/y.js nome ruim\nnot checked: concorrência");
});

test("without findings and without what was not checked, only the verdict", () => {
  assert.equal(describeReview("re-review", { veredito: "PASSOU", achados: [], naoConferido: "  " }), "re-review: PASSOU");
});
