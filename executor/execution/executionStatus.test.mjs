import assert from "node:assert/strict";
import { test } from "node:test";
import { executionStatus } from "./executionStatus.mjs";

const base = { stoppedByQuota: false, states: ["done"], finalCheck: { green: true } };

test("everything ready and final check green: concluded, code 0", () => {
  assert.deepEqual(executionStatus(base), { status: "completed", code: 0 });
});

test("stopped by quota: code 3, even with ready parts", () => {
  assert.deepEqual(executionStatus({ ...base, stoppedByQuota: true }), { status: "stopped-by-quota", code: 3 });
});

test("a part not ready, final check red or missing: incomplete, code 1", () => {
  assert.equal(executionStatus({ ...base, states: ["done", "failed"] }).code, 1);
  assert.equal(executionStatus({ ...base, finalCheck: { green: false } }).code, 1);
  assert.equal(executionStatus({ ...base, finalCheck: null }).code, 1);
});

test("interrupted outweighs the quota and everything ready: code 1", () => {
  assert.deepEqual(executionStatus({ ...base, interrupted: true, stoppedByQuota: true }), { status: "interrupted", code: 1 });
});

test("infrastructure error is incomplete with code 1, even with everything ready or stopped by quota", () => {
  assert.deepEqual(executionStatus({ ...base, infraError: true }), { status: "incomplete", code: 1 });
  assert.deepEqual(executionStatus({ ...base, infraError: true, stoppedByQuota: true }), { status: "incomplete", code: 1 });
});

test("a part failed and another stopped by quota: incomplete, code 1", () => {
  const data = { ...base, stoppedByQuota: true, finalCheck: null };
  assert.deepEqual(executionStatus({ ...data, states: ["failed", "pending"] }), { status: "incomplete", code: 1 });
  assert.deepEqual(executionStatus({ ...data, states: ["done", "blocked", "pending"] }), { status: "incomplete", code: 1 });
  assert.deepEqual(executionStatus({ ...data, states: ["awaiting-review", "pending"] }), { status: "incomplete", code: 1 });
});

test("stopped by quota with parts only ready and pending: code 3", () => {
  assert.deepEqual(executionStatus({ ...base, stoppedByQuota: true, finalCheck: null, states: ["done", "pending"] }), { status: "stopped-by-quota", code: 3 });
});
