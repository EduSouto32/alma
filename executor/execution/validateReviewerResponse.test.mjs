import assert from "node:assert/strict";
import { test } from "node:test";
import { validateReviewerResponse } from "./validateReviewerResponse.mjs";

const achado = (bloqueia) => ({ arquivo: "a.js", linha: 1, defeito: "d", correcao: "c", bloqueia });
const resposta = (veredito, achados = [], naoConferido = "") => ({ veredito, achados, naoConferido });

test("respostas coerentes são válidas, inclusive PASSOU com observação e naoConferido", () => {
  assert.equal(validateReviewerResponse(resposta("PASSOU", [achado(false)], "carga")), null);
  assert.equal(validateReviewerResponse(resposta("FALHOU", [achado(true), achado(false)])), null);
  assert.equal(validateReviewerResponse(resposta("NAO_PROVADO")), null);
});

test("PASSOU com achado que bloqueia e FALHOU sem nenhum são inválidos", () => {
  assert.match(validateReviewerResponse(resposta("PASSOU", [achado(true)])), /PASSOU com achado que bloqueia/);
  assert.match(validateReviewerResponse(resposta("FALHOU", [achado(false)])), /sem nenhum achado que bloqueie/);
  assert.match(validateReviewerResponse(resposta("FALHOU")), /sem nenhum achado que bloqueie/);
});

test("forma errada: não objeto, veredito desconhecido, achados fora de lista, achado sem bloqueia", () => {
  assert.ok(validateReviewerResponse(null));
  assert.ok(validateReviewerResponse({ veredito: "TALVEZ", achados: [] }));
  assert.ok(validateReviewerResponse({ veredito: "PASSOU", achados: "nada" }));
  assert.match(validateReviewerResponse(resposta("FALHOU", [{ arquivo: "a", defeito: "d" }])), /bloqueia/);
});
