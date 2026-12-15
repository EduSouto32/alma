import assert from "node:assert/strict";
import { test } from "node:test";
import { invalidReviewReason } from "./invalidReviewReason.mjs";

const finding = { arquivo: "a.js", linha: 3, defeito: "d", correcao: "c", bloqueia: true };
const observation = { ...finding, bloqueia: false };
const ok = (overrides) => ({ veredito: "PASSOU", achados: [], naoConferido: "", ...overrides });

test("valid responses: PASSOU with observations, FALHOU with one blocking and observations, NAO_PROVADO with any", () => {
  assert.equal(invalidReviewReason(ok()), null);
  assert.equal(invalidReviewReason(ok({ achados: [observation] })), null);
  assert.equal(invalidReviewReason(ok({ veredito: "FALHOU", achados: [observation, { ...finding, linha: null }] })), null);
  assert.equal(invalidReviewReason(ok({ veredito: "NAO_PROVADO", naoConferido: "missing", achados: [finding] })), null);
});

test("FALHOU without a finding, or with only observations, is invalid", () => {
  assert.match(invalidReviewReason(ok({ veredito: "FALHOU" })), /no finding blocks/);
  assert.match(invalidReviewReason(ok({ veredito: "FALHOU", achados: [observation] })), /no finding blocks/);
});

test("PASSOU with a blocking finding is invalid", () => {
  assert.match(invalidReviewReason(ok({ achados: [observation, finding] })), /PASSOU.*blocks/);
});

test("not an object, verdict outside the enum, findings that are not a list and naoConferido that is not text are invalid", () => {
  for (const value of [null, undefined, [], "x"]) assert.match(invalidReviewReason(value), /is not an object/);
  assert.match(invalidReviewReason(ok({ veredito: "OK" })), /invalid verdict: "OK"/);
  assert.match(invalidReviewReason(ok({ achados: "x" })), /achados/);
  assert.match(invalidReviewReason(ok({ naoConferido: 1 })), /naoConferido/);
});

test("a malformed finding says which one it is; linha is an integer from 1 up or null; bloqueia is boolean", () => {
  assert.match(invalidReviewReason(ok({ achados: [observation, null] })), /finding 1: is not an object/);
  assert.match(invalidReviewReason(ok({ achados: [{ ...observation, defeito: 1 }] })), /finding 0: arquivo, defeito and correcao/);
  for (const linha of [0, -1, 1.5, "3", undefined]) assert.match(invalidReviewReason(ok({ achados: [{ ...observation, linha }] })), /linha/, String(linha));
  for (const bloqueia of [undefined, "true", 1, null]) assert.match(invalidReviewReason(ok({ achados: [{ ...observation, bloqueia }] })), /bloqueia/, String(bloqueia));
});
