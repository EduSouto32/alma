import assert from "node:assert/strict";
import { test } from "node:test";
import { validateReviewerResponse } from "./validateReviewerResponse.mjs";

const finding = (blocks) => ({ file: "a.js", line: 1, defect: "d", fix: "c", blocks });
const response = (verdict, findings = [], notChecked = "") => ({ verdict, findings, notChecked });

test("consistent responses are valid, including PASSED with an observation and notChecked", () => {
  assert.equal(validateReviewerResponse(response("PASSED", [finding(false)], "load")), null);
  assert.equal(validateReviewerResponse(response("FAILED", [finding(true), finding(false)])), null);
  assert.equal(validateReviewerResponse(response("NOT_PROVEN")), null);
});

test("PASSED with a blocking finding and FAILED with none are invalid", () => {
  assert.match(validateReviewerResponse(response("PASSED", [finding(true)])), /PASSED with a blocking finding/);
  assert.match(validateReviewerResponse(response("FAILED", [finding(false)])), /without any blocking finding/);
  assert.match(validateReviewerResponse(response("FAILED")), /without any blocking finding/);
});

test("wrong shape: not an object, unknown verdict, findings outside a list, finding without blocks", () => {
  assert.ok(validateReviewerResponse(null));
  assert.ok(validateReviewerResponse({ verdict: "MAYBE", findings: [] }));
  assert.ok(validateReviewerResponse({ verdict: "PASSED", findings: "none" }));
  assert.match(validateReviewerResponse(response("FAILED", [{ file: "a", defect: "d" }])), /blocks/);
});
