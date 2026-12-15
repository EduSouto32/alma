import assert from "node:assert/strict";
import { test } from "node:test";
import { AdapterTimeoutError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { parseOutput } from "./parseOutput.mjs";

const context = { logFile: "r.log", timeoutMs: 1000 };
const output = (structured_output, changes = {}) => ({ code: 0, timedOut: false, stdout: JSON.stringify({ structured_output }), ...changes });

test("returns the valid structured_output", () => {
  const response = { status: "DONE", summary: "done", pending: "" };
  assert.deepEqual(parseOutput(output(response), context), response);
});

test("accepts the three statuses", () => {
  for (const status of ["DONE", "BLOCKED", "NEEDS_CONTEXT"]) {
    assert.equal(parseOutput(output({ status, summary: "r", pending: "p" }), context).status, status);
  }
});

test("an exhausted deadline becomes an AdapterTimeoutError, even with a code and stdout", () => {
  assert.throws(() => parseOutput(output({}, { timedOut: true, code: null }), context), (e) => e instanceof AdapterTimeoutError && e.timeoutMs === 1000 && e.logFile === "r.log");
});

test("a non-zero exit code becomes an AdapterOutputError with the code", () => {
  assert.throws(() => parseOutput({ code: 3, stdout: "", timedOut: false }, context), (e) => e instanceof AdapterOutputError && e.code === 3);
  assert.throws(() => parseOutput({ code: null, stdout: "", timedOut: false }, context), AdapterOutputError);
});

test("output that is not JSON, empty or truncated becomes an AdapterResponseError", () => {
  for (const stdout of ["", "not json", '{"structured_output": {"status": "PRO']) {
    assert.throws(() => parseOutput({ code: 0, stdout, timedOut: false }, context), AdapterResponseError);
  }
});

test("JSON without structured_output, or with it null, text or a list, is a response error", () => {
  for (const stdout of ["{}", "null", "[]", '{"structured_output": null}', '{"structured_output": "x"}', '{"structured_output": []}']) {
    assert.throws(() => parseOutput({ code: 0, stdout, timedOut: false }, context), /structured_output/);
  }
});

test("a status outside the schema and fields that are not text are response errors", () => {
  assert.throws(() => parseOutput(output({ status: "OK", summary: "r", pending: "" }), context), /invalid status/);
  assert.throws(() => parseOutput(output({ status: "DONE", summary: 1, pending: "" }), context), AdapterResponseError);
  assert.throws(() => parseOutput(output({ status: "DONE", summary: "r" }), context), AdapterResponseError);
});
