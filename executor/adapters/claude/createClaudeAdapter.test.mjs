import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { AdapterTimeoutError, AdapterResponseError } from "../shared/adapterErrors.mjs";
import { withTerminal, readOnly } from "./claudeAgentForTest.mjs";
import { createClaudeAdapter } from "./createClaudeAdapter.mjs";
import { ClaudeInvalidCheckError, ClaudeFailureError } from "./claudeErrors.mjs";

const root = path.resolve("root");
const baseOptions = { folder: path.join(root, "part"), logFile: path.join(root, "logFile.log") };
const reading = { role: "explore", task: "Where is X?", done: "The list." };
const writing = { role: "front", task: "Build the screen.", done: "Screen done.", files: ["web/screen/"] };
const response = { status: "DONE", summary: "done", pending: "" };
const success = { code: 0, timedOut: false, stdout: JSON.stringify({ structured_output: response }) };
const config = { check: "npm test", standardPath: "C:/soul-agents/CLAUDE.md" };

function fakeExecutor(output) {
  const calls = [];
  return { calls, execute: async (p) => { calls.push(p); return output; } };
}

test("in read mode returns the same format as runOnAgy and passes the prompt through stdin with the Claude notice", async () => {
  const { execute, calls } = fakeExecutor(success);
  const run = createClaudeAdapter({ agent: readOnly(), ...config });
  const result = await run(reading, { ...baseOptions, processRunner: execute, readStatus: async () => "" });
  assert.deepEqual(result, { mode: "read", ...response, logFile: baseOptions.logFile, unrequestedFiles: [] });
  assert.match(calls[0].input, /^Rules for this run:/);
  assert.match(calls[0].input, /Task:\nWhere is X\?/);
});

test("in implementation, does not read git and puts the part's files in the prompt", async () => {
  const { execute, calls } = fakeExecutor(success);
  const run = createClaudeAdapter({ agent: withTerminal(), ...config });
  const result = await run(writing, { ...baseOptions, processRunner: execute, readStatus: async () => assert.fail("should not read the status") });
  assert.equal(result.mode, "implement");
  assert.deepEqual(result.unrequestedFiles, []);
  assert.match(calls[0].input, /run the check exactly as it is, `npm test`/);
  assert.match(calls[0].input, /may touch[^\n]*\n- web\/screen\//);
});

test("in read mode points out what changed without being asked", async () => {
  const { execute } = fakeExecutor(success);
  const states = ["", "?? x.js\0"];
  const run = createClaudeAdapter({ agent: readOnly(), ...config });
  const result = await run(reading, { ...baseOptions, processRunner: execute, readStatus: async () => states.shift() });
  assert.deepEqual(result.unrequestedFiles, ["x.js"]);
});

test("a response outside the status schema is an AdapterResponseError", async () => {
  const { execute } = fakeExecutor({ ...success, stdout: JSON.stringify({ structured_output: { status: "MAYBE", summary: "", pending: "" } }) });
  const run = createClaudeAdapter({ agent: readOnly(), ...config });
  await assert.rejects(run(writing, { ...baseOptions, processRunner: execute }), (e) => e instanceof AdapterResponseError && /invalid status/.test(e.message));
});

test("is_error and deadline surface typed; in read mode the error carries what changed", async () => {
  const run = createClaudeAdapter({ agent: readOnly(), ...config });
  const statusReader = () => { const states = ["", "?? y.js\0"]; return async () => states.shift() ?? "?? y.js\0"; };
  await assert.rejects(
    run(reading, { ...baseOptions, processRunner: fakeExecutor({ code: 1, timedOut: false, stdout: '{"is_error":true,"subtype":"error_during_execution"}' }).execute, readStatus: statusReader() }),
    (e) => e instanceof ClaudeFailureError && e.unrequestedFiles.join() === "y.js",
  );
  await assert.rejects(
    run(reading, { ...baseOptions, timeoutMs: 5, processRunner: fakeExecutor({ code: null, timedOut: true, stdout: "" }).execute, readStatus: statusReader() }),
    AdapterTimeoutError,
  );
});

test("a failure reading the status does not hide the claude error", async () => {
  const run = createClaudeAdapter({ agent: readOnly(), ...config });
  let reads = 0;
  const readStatus = async () => { if (++reads > 1) throw new Error("git failed"); return ""; };
  await assert.rejects(
    run(reading, { ...baseOptions, processRunner: fakeExecutor({ code: 7, timedOut: false, stdout: "" }).execute, readStatus }),
    (e) => e.code === 7 && /git failed/.test(e.message),
  );
});

test("an unknown role is an error", async () => {
  const run = createClaudeAdapter({ agent: readOnly(), ...config });
  await assert.rejects(run({ ...reading, role: "nonexistent" }, baseOptions), /unknown role/);
});

test("an invalid check on an agent with a terminal fails when the adapter is created, not at the first part", () => {
  assert.throws(() => createClaudeAdapter({ agent: withTerminal(), ...config, check: "npm test (x)" }), ClaudeInvalidCheckError);
});
