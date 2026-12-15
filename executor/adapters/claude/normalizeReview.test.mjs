import assert from "node:assert/strict";
import { test } from "node:test";
import { TEXT_LIMITS } from "./reviewSchema.mjs";
import { normalizeReview } from "./normalizeReview.mjs";

const finding = { file: "a.js", line: 2, defect: "d", fix: "c", blocks: true };

test("line breaks become spaces and the ends are trimmed", () => {
  const r = normalizeReview({ verdict: "FAILED", findings: [{ ...finding, defect: " a\n- b\r\n c ", file: "x\ny" }], notChecked: "p\nq" });
  assert.equal(r.findings[0].defect, "a - b c");
  assert.equal(r.findings[0].file, "x y");
  assert.equal(r.notChecked, "p q");
});

test("at the exact limit the text stays; one character more is cut with an ellipsis, within the limit", () => {
  const exact = "a".repeat(TEXT_LIMITS.defect);
  assert.equal(normalizeReview({ verdict: "FAILED", findings: [{ ...finding, defect: exact }], notChecked: "" }).findings[0].defect, exact);
  const cut = normalizeReview({ verdict: "FAILED", findings: [{ ...finding, defect: exact + "b" }], notChecked: "" }).findings[0].defect;
  assert.equal(cut.length, TEXT_LIMITS.defect);
  assert.ok(cut.endsWith("…"));
});

test("keeps line, blocks and verdict", () => {
  const r = normalizeReview({ verdict: "FAILED", findings: [{ ...finding, line: null, blocks: false }], notChecked: "" });
  assert.deepEqual([r.verdict, r.findings[0].line, r.findings[0].blocks], ["FAILED", null, false]);
});
