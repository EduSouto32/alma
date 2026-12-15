import assert from "node:assert/strict";
import { test } from "node:test";
import { TEXT_LIMITS } from "./reviewSchema.mjs";
import { normalizeReview } from "./normalizeReview.mjs";

const finding = { arquivo: "a.js", linha: 2, defeito: "d", correcao: "c", bloqueia: true };

test("line breaks become spaces and the ends are trimmed", () => {
  const r = normalizeReview({ veredito: "FALHOU", achados: [{ ...finding, defeito: " a\n- b\r\n c ", arquivo: "x\ny" }], naoConferido: "p\nq" });
  assert.equal(r.achados[0].defeito, "a - b c");
  assert.equal(r.achados[0].arquivo, "x y");
  assert.equal(r.naoConferido, "p q");
});

test("at the exact limit the text stays; one character more is cut with an ellipsis, within the limit", () => {
  const exact = "a".repeat(TEXT_LIMITS.defeito);
  assert.equal(normalizeReview({ veredito: "FALHOU", achados: [{ ...finding, defeito: exact }], naoConferido: "" }).achados[0].defeito, exact);
  const cut = normalizeReview({ veredito: "FALHOU", achados: [{ ...finding, defeito: exact + "b" }], naoConferido: "" }).achados[0].defeito;
  assert.equal(cut.length, TEXT_LIMITS.defeito);
  assert.ok(cut.endsWith("…"));
});

test("keeps linha, bloqueia and veredito", () => {
  const r = normalizeReview({ veredito: "FALHOU", achados: [{ ...finding, linha: null, bloqueia: false }], naoConferido: "" });
  assert.deepEqual([r.veredito, r.achados[0].linha, r.achados[0].bloqueia], ["FALHOU", null, false]);
});
