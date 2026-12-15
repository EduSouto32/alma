import assert from "node:assert/strict";
import { test } from "node:test";
import { AdapterTimeoutError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { ClaudeFailureError } from "./claudeErrors.mjs";
import { parseClaudeOutput } from "./parseClaudeOutput.mjs";

const context = { logFile: "r.log", timeoutMs: 1000 };
const output = (document, overrides = {}) => ({ code: 0, timedOut: false, stdout: typeof document === "string" ? document : JSON.stringify(document), ...overrides });

test("returns the structured_output, the permission denials and the cost", () => {
  const denial = { tool_name: "Bash" };
  const result = parseClaudeOutput(
    output({ is_error: false, structured_output: { a: 1 }, permission_denials: [denial], total_cost_usd: 0.12 }), context,
  );
  assert.deepEqual(result, { structuredOutput: { a: 1 }, permissionDenials: [denial], costUsd: 0.12 });
});

test("without permission_denials or cost: empty list and null cost", () => {
  assert.deepEqual(parseClaudeOutput(output({ structured_output: {} }), context), { structuredOutput: {}, permissionDenials: [], costUsd: null });
});

test("an exhausted deadline beats everything", () => {
  assert.throws(() => parseClaudeOutput(output({}, { timedOut: true, code: null }), context), (e) => e instanceof AdapterTimeoutError && e.cli === "claude" && e.timeoutMs === 1000);
});

test("is_error becomes ClaudeFailureError with the subtype, even with exit code zero or non-zero", () => {
  for (const code of [0, 1]) {
    assert.throws(
      () => parseClaudeOutput(output({ is_error: true, subtype: "error_max_turns" }, { code }), context),
      (e) => e instanceof ClaudeFailureError && e.subtype === "error_max_turns" && /error_max_turns/.test(e.message),
    );
  }
});

test("a non-zero exit code without error JSON is an AdapterOutputError", () => {
  assert.throws(() => parseClaudeOutput(output("", { code: 3 }), context), (e) => e instanceof AdapterOutputError && e.code === 3);
  assert.throws(() => parseClaudeOutput(output("", { code: null }), context), AdapterOutputError);
});

test("empty, truncated, list or text stdout becomes AdapterResponseError", () => {
  for (const stdout of ["", '{"structured_output": {', "[]", "42", "junk"]) {
    assert.throws(() => parseClaudeOutput(output(stdout), context), AdapterResponseError, stdout);
  }
});

test("without structured_output, or with it null, a list or text, is an AdapterResponseError", () => {
  for (const document of [{}, { structured_output: null }, { structured_output: [] }, { structured_output: "x" }]) {
    assert.throws(() => parseClaudeOutput(output(document), context), (e) => e instanceof AdapterResponseError && /structured_output/.test(e.message));
  }
});
