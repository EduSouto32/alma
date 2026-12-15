import assert from "node:assert/strict";
import { mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  AdapterTimeoutError,
  AdapterRecordInsideFolderError,
  AdapterResponseError,
  AdapterOutputError,
  AdapterError,
} from "../shared/adapterErrors.mjs";
import { RESPONSE_SCHEMA } from "../shared/responseSchema.mjs";
import { PINNED_NOTICE } from "./pinnedNotice.mjs";
import { PRIVATE_CONFIG, PRIVATE_MODEL } from "./privateConfig.mjs";
import { OpencodeFreeLimitError, OpencodeNotFoundError, OpencodeWriteRoleError } from "./opencodeErrors.mjs";
import { runOnOpencode } from "./runOnOpencode.mjs";

const reading = { role: "explore", task: "Where is X?", done: "The list with path and line.", startPaths: ["src/"] };
const response = { status: "DONE", summary: "in src/x.mjs:4", pending: "" };
const outputWithText = (text, changes = {}) => ({
  code: 0,
  timedOut: false,
  stdout: [
    JSON.stringify({ type: "step_start", part: {} }),
    JSON.stringify({ type: "text", part: { text: "reading files..." } }),
    JSON.stringify({ type: "text", part: { text } }),
    JSON.stringify({ type: "step_finish", part: { reason: "stop" } }),
  ].join("\n"),
  ...changes,
});
const success = outputWithText(JSON.stringify(response));

// the part's folder and the logs folder are siblings: the log stays outside the part's folder
async function withLog(body) {
  const root = await mkdtemp(path.join(tmpdir(), "soul-agents-opencode-"));
  try {
    await body(path.join(root, "part"), path.join(root, "logFile.log"));
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

function fakeExecutor(output) {
  const calls = [];
  const execute = async (request) => {
    calls.push(request);
    return typeof output === "function" ? output(request) : output;
  };
  return { execute, calls };
}

test("runs with the exact arguments and environment of the private mode, stdin closed, and deletes the temporary folder at the end", () =>
  withLog(async (folder, logFile) => {
    let configFolderDuring = null;
    let filesInConfigDuring = null;
    const { execute, calls } = fakeExecutor(async (request) => {
      configFolderDuring = request.env.XDG_CONFIG_HOME;
      filesInConfigDuring = await readdir(configFolderDuring);
      await writeFile(path.join(configFolderDuring, "created.json"), "{}");
      return success;
    });
    const baseEnv = {
      PATH: "/usr/bin",
      XDG_CONFIG_HOME: "/home/dev/.config",
      OPENCODE_CONFIG: "/etc/opencode.json",
      OPENCODE_API_KEY: "secret",
      OPENCODE_CONFIG_CONTENT: '{"permission":{"bash":"allow"}}',
      opencode_custom: "cannot-inherit",
    };

    const result = await runOnOpencode(reading, {
      folder: folder,
      logFile,
      timeoutMs: 1234,
      locate: () => "/bin/opencode",
      baseEnv,
      processRunner: execute,
      readStatus: async () => "",
    });

    assert.deepEqual(result, { mode: "read", ...response, logFile, unrequestedFiles: [] });
    const [request] = calls;
    assert.equal(request.command, "/bin/opencode");
    assert.equal(request.cwd, folder);
    assert.equal(request.timeoutMs, 1234);
    assert.equal(request.logFile, logFile);
    assert.equal(request.input, undefined);

    assert.deepEqual(request.args.slice(0, -1), ["run", "--pure", "--format", "json", "--print-logs", "--log-level", "ERROR", "-m", PRIVATE_MODEL]);
    const prompt = request.args.at(-1);
    assert.ok(prompt.startsWith(PINNED_NOTICE));
    assert.ok(prompt.includes(JSON.stringify(RESPONSE_SCHEMA)));

    assert.deepEqual(filesInConfigDuring, []);
    const relative = path.relative(path.resolve(folder), path.resolve(configFolderDuring));
    assert.ok(relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative), "XDG_CONFIG_HOME must be outside the part folder");

    const config = JSON.parse(request.env.OPENCODE_CONFIG_CONTENT);
    assert.deepEqual(config, PRIVATE_CONFIG);
    assert.equal(config.permission.edit, "deny");
    assert.equal(config.permission.bash, "deny");
    assert.equal(config.permission.grep, "deny");
    assert.equal(config.permission.webfetch, "deny");
    assert.equal(request.env.PATH, "/usr/bin");
    const opencodeKeys = Object.keys(request.env).filter((key) => /^opencode_/i.test(key));
    assert.deepEqual(opencodeKeys.sort(), ["OPENCODE_CONFIG_CONTENT", "OPENCODE_DISABLE_CLAUDE_CODE", "OPENCODE_DISABLE_EXTERNAL_SKILLS", "OPENCODE_DISABLE_PROJECT_CONFIG"]);
    assert.equal(request.env.PWD, folder);

    await assert.rejects(stat(configFolderDuring), { code: "ENOENT" });
  }));

test("accepts a valid response inside a code fence", () =>
  withLog(async (folder, logFile) => {
    const fenced = outputWithText(`\`\`\`json\n${JSON.stringify(response)}\n\`\`\``);
    const result = await runOnOpencode(reading, {
      folder: folder, logFile, command: "/bin/opencode",
      processRunner: fakeExecutor(fenced).execute, readStatus: async () => "",
    });
    assert.deepEqual(result, { mode: "read", ...response, logFile, unrequestedFiles: [] });
  }));

test("returns the files that changed without being asked", () =>
  withLog(async (folder, logFile) => {
    const states = ["?? old.txt\0", "?? old.txt\0 M src/a.js\0"];
    const result = await runOnOpencode(reading, {
      folder: folder, logFile, command: "/bin/opencode",
      processRunner: fakeExecutor(success).execute, readStatus: async () => states.shift(),
    });
    assert.deepEqual(result.unrequestedFiles, ["src/a.js"]);
  }));

test("an exhausted deadline surfaces as an AdapterTimeoutError, carries what changed, and deletes the temporary folder", () =>
  withLog(async (folder, logFile) => {
    let configFolder = null;
    const states = ["", " M x.js\0"];
    const { execute } = fakeExecutor(async (request) => {
      configFolder = request.env.XDG_CONFIG_HOME;
      return { code: null, stdout: "", timedOut: true };
    });
    await assert.rejects(
      runOnOpencode(reading, { folder, logFile, timeoutMs: 50, command: "/bin/opencode", processRunner: execute, readStatus: async () => states.shift() }),
      (error) => error instanceof AdapterTimeoutError && error.cli === "opencode" && error.timeoutMs === 50 && error.logFile === logFile && error.unrequestedFiles.join() === "x.js",
    );
    await assert.rejects(stat(configFolder), { code: "ENOENT" });
  }));

test("a non-zero exit, an invalid response and output without text surface typed and delete the temporary folder", () =>
  withLog(async (folder, logFile) => {
    const cases = [
      [{ code: 1, stdout: "", timedOut: false }, AdapterOutputError],
      [outputWithText("not json"), AdapterResponseError],
      [outputWithText(JSON.stringify({ status: "OK", summary: "r", pending: "" })), AdapterResponseError],
      [{ code: 0, stdout: JSON.stringify({ type: "step_finish" }), timedOut: false }, AdapterResponseError],
    ];
    for (const [output, ErrorType] of cases) {
      let configFolder = null;
      const { execute } = fakeExecutor(async (request) => {
        configFolder = request.env.XDG_CONFIG_HOME;
        return output;
      });
      await assert.rejects(
        runOnOpencode(reading, { folder, logFile, command: "/bin/opencode", processRunner: execute, readStatus: async () => "" }),
        ErrorType,
      );
      await assert.rejects(stat(configFolder), { code: "ENOENT" });
    }
  }));

test("a failure starting the process also deletes the temporary folder", () =>
  withLog(async (folder, logFile) => {
    let configFolder = null;
    const { execute } = fakeExecutor(async (request) => {
      configFolder = request.env.XDG_CONFIG_HOME;
      throw new Error("spawn failed");
    });
    await assert.rejects(
      runOnOpencode(reading, { folder, logFile, command: "/bin/opencode", processRunner: execute, readStatus: async () => "" }),
      /spawn failed/,
    );
    await assert.rejects(stat(configFolder), { code: "ENOENT" });
  }));

test("a role that writes is refused with OpencodeWriteRoleError before running anything", () =>
  withLog(async (folder, logFile) => {
    for (const role of ["front", "mechanical", "rule", "data-tests"]) {
      const { execute, calls } = fakeExecutor(success);
      await assert.rejects(
        runOnOpencode({ ...reading, role }, {
          folder: folder, logFile, command: "/bin/opencode",
          processRunner: execute,
          readStatus: async () => assert.fail("should not read the status"),
        }),
        (error) => error instanceof OpencodeWriteRoleError && error instanceof AdapterError && error.role === role,
      );
      assert.equal(calls.length, 0);
    }
  }));

test("an unknown role is an error before running anything", () =>
  withLog(async (folder, logFile) => {
    const { execute, calls } = fakeExecutor(success);
    await assert.rejects(
      runOnOpencode({ ...reading, role: "x" }, { folder, logFile, command: "/bin/opencode", processRunner: execute }),
      /unknown role/,
    );
    assert.equal(calls.length, 0);
  }));

test("a log inside the part's folder is refused before running", () =>
  withLog(async (folder) => {
    const { execute, calls } = fakeExecutor(success);
    const logFile = path.join(folder, "logFile.log");
    await assert.rejects(
      runOnOpencode(reading, { folder, logFile, command: "/bin/opencode", processRunner: execute, readStatus: async () => "" }),
      AdapterRecordInsideFolderError,
    );
    assert.equal(calls.length, 0);
  }));

test("with no command given and no opencode on PATH, it surfaces OpencodeNotFoundError before running", () =>
  withLog(async (folder, logFile) => {
    const { execute, calls } = fakeExecutor(success);
    await assert.rejects(
      runOnOpencode(reading, { folder, logFile, locate: () => null, processRunner: execute, readStatus: async () => "" }),
      OpencodeNotFoundError,
    );
    assert.equal(calls.length, 0);
  }));

test("a failure reading the status after the error does not hide the original error: the message is appended", () =>
  withLog(async (folder, logFile) => {
    let reads = 0;
    const readStatus = async () => { if (++reads === 2) throw new Error("git failed"); return ""; };
    await assert.rejects(
      runOnOpencode(reading, {
        folder: folder, logFile, command: "/bin/opencode",
        processRunner: fakeExecutor({ code: 7, stdout: "", timedOut: false }).execute,
        readStatus,
      }),
      (error) => error instanceof AdapterOutputError && error.code === 7 && /code 7/.test(error.message) && /git failed/.test(error.message),
    );
  }));

test("passes the signal on and uses the default deadline of 300_000 ms", () =>
  withLog(async (folder, logFile) => {
    const { execute, calls } = fakeExecutor(success);
    const control = new AbortController();
    await runOnOpencode(reading, { folder, logFile, command: "/bin/opencode", signal: control.signal, processRunner: execute, readStatus: async () => "" });
    assert.equal(calls[0].signal.aborted, false);
    control.abort();
    assert.equal(calls[0].signal.aborted, true);
    assert.equal(calls[0].timeoutMs, 300_000);
  }));

test("an exhausted free quota aborts at once, even with the message split across two chunks", () =>
  withLog(async (folder, logFile) => {
    const { execute } = fakeExecutor(async ({ onStderr, signal }) => {
      onStderr('level=ERROR error="AI_APICallError: Free usage li');
      assert.equal(signal.aborted, false);
      onStderr("mit reached. Free models...");
      assert.equal(signal.aborted, true);
      return { code: null, stdout: "", timedOut: false };
    });
    await assert.rejects(
      runOnOpencode(reading, { folder, logFile, command: "/bin/opencode", processRunner: execute, readStatus: async () => "" }),
      (error) => error instanceof OpencodeFreeLimitError && error.logFile === logFile,
    );
  }));

test("if the response had already left when the quota ran out, it counts", () =>
  withLog(async (folder, logFile) => {
    const { execute } = fakeExecutor(async ({ onStderr }) => {
      onStderr("Free usage limit reached");
      return success;
    });
    const result = await runOnOpencode(reading, { folder, logFile, command: "/bin/opencode", processRunner: execute, readStatus: async () => "" });
    assert.equal(result.status, "DONE");
  }));

test("another error on stderr does not abort: the response counts", () =>
  withLog(async (folder, logFile) => {
    const { execute } = fakeExecutor(async ({ onStderr }) => {
      onStderr("level=ERROR Service Unavailable");
      return success;
    });
    const result = await runOnOpencode(reading, { folder, logFile, command: "/bin/opencode", processRunner: execute, readStatus: async () => "" });
    assert.equal(result.status, "DONE");
  }));
