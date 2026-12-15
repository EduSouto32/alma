import assert from "node:assert/strict";
import { test } from "node:test";
import { validateReviewerResponse } from "./validateReviewerResponse.mjs";

const finding = (bloqueia) => ({ arquivo: "a.js", linha: 1, defeito: "d", correcao: "c", bloqueia });
const response = (veredito, achados = [], naoConferido = "") => ({ veredito, achados, naoConferido });

test("consistent responses are valid, including PASSOU with an observation and naoConferido", () => {
  assert.equal(validateReviewerResponse(response("PASSOU", [finding(false)], "carga")), null);
  assert.equal(validateReviewerResponse(response("FALHOU", [finding(true), finding(false)])), null);
  assert.equal(validateReviewerResponse(response("NAO_PROVADO")), null);
});

test("PASSOU with a blocking finding and FALHOU with none are invalid", () => {
  assert.match(validateReviewerResponse(response("PASSOU", [finding(true)])), /PASSOU with a blocking finding/);
  assert.match(validateReviewerResponse(response("FALHOU", [finding(false)])), /without any blocking finding/);
  assert.match(validateReviewerResponse(response("FALHOU")), /without any blocking finding/);
});

test("wrong shape: not an object, unknown verdict, findings outside a list, finding without blocks", () => {
  assert.ok(validateReviewerResponse(null));
  assert.ok(validateReviewerResponse({ veredito: "TALVEZ", achados: [] }));
  assert.ok(validateReviewerResponse({ veredito: "PASSOU", achados: "nada" }));
  assert.match(validateReviewerResponse(response("FALHOU", [{ arquivo: "a", defeito: "d" }])), /blocks/);
});
