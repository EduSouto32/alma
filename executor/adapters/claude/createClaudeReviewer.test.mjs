import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { AdapterResponseError } from "../shared/adapterErrors.mjs";
import { readOnly } from "./claudeAgentForTest.mjs";
import { createClaudeReviewer } from "./createClaudeReviewer.mjs";
import { REVIEW_SCHEMA } from "./reviewSchema.mjs";
import { ClaudeFailureError } from "./claudeErrors.mjs";

const root = path.resolve("root");
const options = { folder: path.join(root, "part"), logFile: path.join(root, "r.log") };
const request = { part: { task: "T", done: "P", files: ["a/"] }, diff: "+x", mode: "normal" };
const finding = { file: "a.js", line: 2, defect: "d", fix: "c", blocks: true };
const outputWith = (structured_output) => ({ code: 0, timedOut: false, stdout: JSON.stringify({ structured_output }) });

function fakeExecutor(output) {
  const calls = [];
  return { calls, execute: async (p) => { calls.push(p); return output; } };
}
const reviewer = () => createClaudeReviewer({ agent: readOnly(), standardPath: "C:/soul-agents/CLAUDE.md" });

test("returns the verdict, the findings and the unchecked part; the prompt goes through stdin and the schema is the review one", async () => {
  const response = { verdict: "FAILED", findings: [finding], notChecked: "performance" };
  const { execute, calls } = fakeExecutor(outputWith(response));
  const result = await reviewer()(request, { ...options, processRunner: execute });
  assert.deepEqual(result, response);
  assert.match(calls[0].input, /Mode: normal/);
  const args = calls[0].args;
  assert.deepEqual(JSON.parse(args[args.indexOf("--json-schema") + 1]), REVIEW_SCHEMA);
  assert.ok(!args.some((a) => /^Bash/.test(a)), "the reviewer has no terminal");
});

test("PASSED with observations is accepted; PASSED with a blocking finding, FAILED without any blocking one and line 0 are typed errors", async () => {
  const observation = { ...finding, blocks: false };
  const { execute } = fakeExecutor(outputWith({ verdict: "PASSED", findings: [observation], notChecked: "" }));
  assert.equal((await reviewer()(request, { ...options, processRunner: execute })).verdict, "PASSED");
  for (const response of [
    { verdict: "PASSED", findings: [finding], notChecked: "" },
    { verdict: "FAILED", findings: [observation], notChecked: "" },
    { verdict: "FAILED", findings: [{ ...finding, line: 0 }], notChecked: "" },
  ]) {
    await assert.rejects(reviewer()(request, { ...options, processRunner: fakeExecutor(outputWith(response)).execute }), AdapterResponseError);
  }
});

test("long texts and texts with line breaks come out normalized", async () => {
  const response = { verdict: "FAILED", findings: [{ ...finding, defect: "a\nb", fix: "c".repeat(5_000) }], notChecked: "" };
  const { execute } = fakeExecutor(outputWith(response));
  const { findings } = await reviewer()(request, { ...options, processRunner: execute });
  assert.equal(findings[0].defect, "a b");
  assert.equal(findings[0].fix.length, 1_000);
});

test("FAILED without a finding and a response outside the format are AdapterResponseError", async () => {
  for (const response of [{ verdict: "FAILED", findings: [], notChecked: "" }, { verdict: "MAYBE", findings: [], notChecked: "" }, {}]) {
    const { execute } = fakeExecutor(outputWith(response));
    await assert.rejects(reviewer()(request, { ...options, processRunner: execute }), (e) => e instanceof AdapterResponseError && e.cli === "claude");
  }
});

test("is_error surfaces typed", async () => {
  const { execute } = fakeExecutor({ code: 1, timedOut: false, stdout: '{"is_error":true,"subtype":"error_max_turns"}' });
  await assert.rejects(reviewer()(request, { ...options, processRunner: execute }), ClaudeFailureError);
});

test("an unknown mode is an error before running the process", async () => {
  const { execute, calls } = fakeExecutor(outputWith({}));
  await assert.rejects(reviewer()({ ...request, mode: "x" }, { ...options, processRunner: execute }), /unknown review mode/);
  assert.equal(calls.length, 0);
});
