import assert from "node:assert/strict";
import { test } from "node:test";
import { invalidReviewReason } from "./invalidReviewReason.mjs";

const finding = { file: "a.js", line: 3, defect: "d", fix: "c", blocks: true };
const observation = { ...finding, blocks: false };
const ok = (overrides) => ({ verdict: "PASSED", findings: [], notChecked: "", ...overrides });

test("valid responses: PASSED with observations, FAILED with one blocking and observations, NOT_PROVEN with any", () => {
  assert.equal(invalidReviewReason(ok()), null);
  assert.equal(invalidReviewReason(ok({ findings: [observation] })), null);
  assert.equal(invalidReviewReason(ok({ verdict: "FAILED", findings: [observation, { ...finding, line: null }] })), null);
  assert.equal(invalidReviewReason(ok({ verdict: "NOT_PROVEN", notChecked: "missing", findings: [finding] })), null);
});

test("FAILED without a finding, or with only observations, is invalid", () => {
  assert.match(invalidReviewReason(ok({ verdict: "FAILED" })), /no finding blocks/);
  assert.match(invalidReviewReason(ok({ verdict: "FAILED", findings: [observation] })), /no finding blocks/);
});

test("PASSED with a blocking finding is invalid", () => {
  assert.match(invalidReviewReason(ok({ findings: [observation, finding] })), /PASSED.*blocks/);
});

test("not an object, verdict outside the enum, findings that are not a list and notChecked that is not text are invalid", () => {
  for (const value of [null, undefined, [], "x"]) assert.match(invalidReviewReason(value), /is not an object/);
  assert.match(invalidReviewReason(ok({ verdict: "OK" })), /invalid verdict: "OK"/);
  assert.match(invalidReviewReason(ok({ findings: "x" })), /findings/);
  assert.match(invalidReviewReason(ok({ notChecked: 1 })), /notChecked/);
});

test("a malformed finding says which one it is; line is an integer from 1 up or null; blocks is boolean", () => {
  assert.match(invalidReviewReason(ok({ findings: [observation, null] })), /finding 1: is not an object/);
  assert.match(invalidReviewReason(ok({ findings: [{ ...observation, defect: 1 }] })), /finding 0: file, defect and fix/);
  for (const line of [0, -1, 1.5, "3", undefined]) assert.match(invalidReviewReason(ok({ findings: [{ ...observation, line }] })), /line/, String(line));
  for (const blocks of [undefined, "true", 1, null]) assert.match(invalidReviewReason(ok({ findings: [{ ...observation, blocks }] })), /blocks/, String(blocks));
});
