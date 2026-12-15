import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { AdapterTimeoutError, AdapterRecordInsideFolderError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { RESPONSE_SCHEMA } from "../shared/responseSchema.mjs";
import { runOnAgy } from "./runOnAgy.mjs";

const reading = { role: "explore", task: "Where is X?", done: "The list." };
const writing = { role: "front", task: "Build the screen.", done: "Screen done.", files: ["web/screen/"], startPaths: ["web/"] };
const response = { status: "DONE", summary: "done", pending: "" };
const success = { code: 0, timedOut: false, stdout: JSON.stringify({ structured_output: response }) };

// the part's folder and the logs folder are siblings: the log stays outside the part's folder
async function withLog(body) {
  const root = await mkdtemp(path.join(tmpdir(), "soul-agents-agy-"));
  try {
    await body(path.join(root, "part"), path.join(root, "logFile.log"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

function fakeExecutor(output) {
  const calls = [];
  const execute = async (request) => { calls.push(request); return typeof output === "function" ? output(request) : output; };
  return { execute, calls };
}

test("in read mode, runs with --mode plan in the folder, writes the schema next to the log and returns the response", () =>
  withLog(async (folder, logFile) => {
    const { execute, calls } = fakeExecutor(success);
    const result = await runOnAgy(reading, { folder, logFile, timeoutMs: 1234, processRunner: execute, readStatus: async () => "" });
    assert.deepEqual(result, { mode: "read", ...response, logFile, unrequestedFiles: [] });
    const [request] = calls;
    assert.equal(request.command, "agy");
    assert.equal(request.cwd, folder);
    assert.equal(request.timeoutMs, 1234);
    assert.equal(request.logFile, logFile);
    assert.equal(request.args[request.args.indexOf("--mode") + 1], "plan");
    const schemaFile = request.args[request.args.indexOf("--json-schema") + 1];
    assert.equal(schemaFile, `${logFile}.schema.json`);
    assert.deepEqual(JSON.parse(await readFile(schemaFile, "utf8")), RESPONSE_SCHEMA);
  }));

test("in implementation, runs with accept-edits, puts the files in the prompt and does not read git", () =>
  withLog(async (folder, logFile) => {
    const { execute, calls } = fakeExecutor(success);
    const readStatus = async () => assert.fail("should not read the status");
    const result = await runOnAgy(writing, { folder, logFile, processRunner: execute, readStatus });
    assert.equal(result.mode, "implement");
    assert.deepEqual(result.unrequestedFiles, []);
    const args = calls[0].args;
    assert.equal(args[args.indexOf("--mode") + 1], "accept-edits");
    assert.match(args[args.indexOf("-p") + 1], /may touch[^\n]*\n- web\/screen\//);
    assert.equal(calls[0].timeoutMs, 900_000);
  }));

test("the default deadline depends on the mode: reading 5 min, writing 15 min", () =>
  withLog(async (folder, logFile) => {
    const { execute, calls } = fakeExecutor(success);
    await runOnAgy(reading, { folder, logFile, processRunner: execute, readStatus: async () => "" });
    await runOnAgy(writing, { folder, logFile, processRunner: execute, readStatus: async () => "" });
    assert.deepEqual(calls.map((request) => request.timeoutMs), [300_000, 900_000]);
  }));

test("in read mode, returns the files that changed without being asked", () =>
  withLog(async (folder, logFile) => {
    const states = ["?? old.txt\0", "?? old.txt\0 M src/a.js\0"];
    const result = await runOnAgy(reading, { folder, logFile, processRunner: fakeExecutor(success).execute, readStatus: async () => states.shift() });
    assert.deepEqual(result.unrequestedFiles, ["src/a.js"]);
  }));

test("an exhausted deadline surfaces as an AdapterTimeoutError, and in read mode the error carries what changed", () =>
  withLog(async (folder, logFile) => {
    const states = ["", " M x.js\0"];
    await assert.rejects(
      runOnAgy(reading, { folder, logFile, timeoutMs: 50, processRunner: fakeExecutor({ code: null, stdout: "", timedOut: true }).execute, readStatus: async () => states.shift() }),
      (error) => error instanceof AdapterTimeoutError && error.timeoutMs === 50 && error.logFile === logFile && error.unrequestedFiles.join() === "x.js",
    );
  }));

test("a non-zero exit and malformed output surface typed", () =>
  withLog(async (folder, logFile) => {
    const options = (output) => ({ folder, logFile, processRunner: fakeExecutor(output).execute, readStatus: async () => "" });
    await assert.rejects(runOnAgy(reading, options({ code: 1, stdout: "", timedOut: false })), AdapterOutputError);
    await assert.rejects(runOnAgy(reading, options({ code: 0, stdout: "junk", timedOut: false })), AdapterResponseError);
    await assert.rejects(runOnAgy(writing, options({ code: 0, stdout: "{}", timedOut: false })), AdapterResponseError);
  }));

test("an unknown role is an error before running anything", () =>
  withLog(async (folder, logFile) => {
    const { execute, calls } = fakeExecutor(success);
    await assert.rejects(runOnAgy({ ...reading, role: "x" }, { folder, logFile, processRunner: execute }), /unknown role/);
    assert.equal(calls.length, 0);
  }));

test("a log inside the part's folder is refused before running or writing the schema", () =>
  withLog(async (folder) => {
    const { execute, calls } = fakeExecutor(success);
    const logFile = path.join(folder, "logFile.log");
    await assert.rejects(runOnAgy(reading, { folder, logFile, processRunner: execute, readStatus: async () => "" }), AdapterRecordInsideFolderError);
    assert.equal(calls.length, 0);
  }));

test("a failure reading the status after the error does not hide the original error: the message is appended", () =>
  withLog(async (folder, logFile) => {
    let reads = 0;
    const readStatus = async () => { if (++reads === 2) throw new Error("git failed"); return ""; };
    await assert.rejects(
      runOnAgy(reading, { folder, logFile, processRunner: fakeExecutor({ code: 7, stdout: "", timedOut: false }).execute, readStatus }),
      (error) => error instanceof AdapterOutputError && error.code === 7 && /code 7/.test(error.message) && /git failed/.test(error.message),
    );
  }));

test("passes the signal on to the process runner", () =>
  withLog(async (folder, logFile) => {
    const { execute, calls } = fakeExecutor(success);
    const signal = new AbortController().signal;
    await runOnAgy(writing, { folder, logFile, signal, processRunner: execute, readStatus: async () => "" });
    assert.equal(calls[0].signal, signal);
  }));
