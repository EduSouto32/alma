import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { AdapterRecordInsideFolderError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { withTerminal } from "./claudeAgentForTest.mjs";
import { runClaudeWithSchema } from "./runClaudeWithSchema.mjs";

const root = path.resolve("root");
const folder = path.join(root, "part");
const logFile = path.join(root, "logFile.log");
const schema = { type: "object" };
const request = { agent: withTerminal(), prompt: "Review this.", schema, check: "npm test", standardPath: "C:/soul-agents/CLAUDE.md" };
const success = { code: 0, timedOut: false, stdout: JSON.stringify({ structured_output: { verdict: "ok" }, total_cost_usd: 0.5 }) };

function fakeExecutor(output) {
  const calls = [];
  return { calls, execute: async (p) => { calls.push(p); return output; } };
}

test("sends the prompt through stdin, runs in the folder and returns the structured_output without validating it", async () => {
  const { execute, calls } = fakeExecutor(success);
  const result = await runClaudeWithSchema(request, { folder, logFile, timeoutMs: 77, processRunner: execute });
  assert.deepEqual(result, { structuredOutput: { verdict: "ok" }, permissionDenials: [], costUsd: 0.5 });
  const [call] = calls;
  assert.equal(call.command, "claude");
  assert.equal(call.input, "Review this.");
  assert.equal(call.cwd, folder);
  assert.equal(call.logFile, logFile);
  assert.equal(call.timeoutMs, 77);
  assert.ok(!call.args.includes("Review this."));
  assert.deepEqual(JSON.parse(call.args[call.args.indexOf("--json-schema") + 1]), schema);
});

test("a huge prompt does not count on the command line: it goes through stdin whole", async () => {
  const { execute, calls } = fakeExecutor(success);
  const prompt = "x".repeat(500_000);
  await runClaudeWithSchema({ ...request, prompt }, { folder, logFile, processRunner: execute });
  assert.equal(calls[0].input.length, 500_000);
});

test("passes the given signal and command", async () => {
  const { execute, calls } = fakeExecutor(success);
  const signal = new AbortController().signal;
  await runClaudeWithSchema(request, { folder, logFile, command: "claude.exe", signal, processRunner: execute });
  assert.equal(calls[0].command, "claude.exe");
  assert.equal(calls[0].signal, signal);
});

test("a log inside the folder is an error, without running the process", async () => {
  const { execute, calls } = fakeExecutor(success);
  await assert.rejects(runClaudeWithSchema(request, { folder, logFile: path.join(folder, "r.log"), processRunner: execute }), AdapterRecordInsideFolderError);
  assert.equal(calls.length, 0);
});

test("an output error surfaces typed", async () => {
  const { execute } = fakeExecutor({ code: 2, timedOut: false, stdout: "" });
  await assert.rejects(runClaudeWithSchema(request, { folder, logFile, processRunner: execute }), AdapterOutputError);
});
