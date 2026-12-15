import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { AdapterOutputError } from "../adapters/shared/adapterErrors.mjs";
import { PUBLIC_PROFILE } from "../adapters/opencode/opencodeProfiles.mjs";
import { callAi } from "./callAi.mjs";
import { CallError } from "./callError.mjs";

const RESPONSE = { mode: "read", status: "DONE", summary: "r", pending: "", logFile: "x", unrequestedFiles: [] };
const forbidden = (name) => () => assert.fail(`should not call ${name}`);

async function withCall(use) {
  const temporaryFolder = await mkdtemp(path.join(tmpdir(), "soul-agents-call-test-"));
  const calls = [];
  const adapter = (ia, response = RESPONSE) => async (part, options) => {
    calls.push({ ia, part, options, material: (await stat(options.folder).catch(() => null))?.isDirectory() ?? false });
    if (response instanceof Error) throw response;
    return response;
  };
  const call = (request, response) => callAi({
    task: "Where is X?", tempFolder: temporaryFolder,
    adapters: { gemini: adapter("gemini", response), opencode: adapter("opencode", response) },
    clone: forbidden("clone"), checkWorktree: forbidden("checkWorktree"), readStatus: forbidden("readStatus"),
    ...request,
  });
  try {
    await use({ call, calls, tempFolder: temporaryFolder });
  } finally {
    await rm(temporaryFolder, { recursive: true, force: true });
  }
}

test("reading runs in the given folder, without the public profile, with the record outside it", () =>
  withCall(async ({ call, calls, tempFolder }) => {
    for (const ia of ["gemini", "opencode"]) await call({ ia, mode: "read", folder: "/project" });
    assert.deepEqual(calls.map((c) => [c.ia, c.part.role, c.options.folder, c.options.profile]), [
      ["gemini", "explore", "/project", undefined], ["opencode", "explore", "/project", undefined],
    ]);
    assert.ok(calls.every((c) => c.options.logFile.startsWith(tempFolder)));
    assert.notEqual(calls[0].options.logFile, calls[1].options.logFile);
  }));

test("a reading that touched files returns which ones", () =>
  withCall(async ({ call }) => {
    const response = await call({ ia: "gemini", mode: "read", folder: "/project" }, { ...RESPONSE, unrequestedFiles: ["a.mjs", "b.mjs"] });
    assert.equal(response.files, "a.mjs, b.mjs");
  }));

test("implementation checks the worktree first and returns what changed in it", () =>
  withCall(async ({ call, calls }) => {
    const checked = [];
    const response = await call({
      ia: "gemini", mode: "implement", folder: "/part",
      checkWorktree: async (folder) => { checked.push(folder); }, readStatus: async () => " M a.mjs\0?? b.mjs\0",
    });
    assert.deepEqual(checked, ["/part"]);
    assert.equal(calls[0].part.role, "mechanical");
    assert.equal(response.files, " M a.mjs, ?? b.mjs");
  }));

test("an implementation that fails midway says in the error what was left changed", () =>
  withCall(async ({ call }) => {
    const failure = new AdapterOutputError("agy", 1, "/t/logFile.log");
    const request = { ia: "gemini", mode: "implement", folder: "/part", checkWorktree: async () => {}, readStatus: async () => " M a.mjs\0" };
    await assert.rejects(call(request, failure), (error) => error === failure && error.unrequestedFiles[0] === " M a.mjs");
  }));

test("implementation in the main checkout does not call the AI", () =>
  withCall(async ({ call, calls, tempFolder }) => {
    const checkWorktree = async () => { throw new CallError("main checkout"); };
    await assert.rejects(call({ ia: "gemini", mode: "implement", folder: "/p", checkWorktree }), CallError);
    assert.equal(calls.length, 0);
    assert.deepEqual(await readdir(tempFolder), []);
  }));

test("public with a folder runs in the clone, never in the local folder, and deletes the clone at the end", () =>
  withCall(async ({ call, calls }) => {
    await call({ ia: "opencode", mode: "public", folder: "/project", clone: async ({ folder, destination }) => { assert.equal(folder, "/project"); await mkdir(destination); } });
    const [{ options, material }] = calls;
    assert.notEqual(options.folder, "/project");
    assert.equal(material, true);
    assert.equal(options.profile, PUBLIC_PROFILE);
    await assert.rejects(stat(options.folder), { code: "ENOENT" });
  }));

test("public without a folder runs in an empty folder, without reading git status, and deletes it even on error", () =>
  withCall(async ({ call, calls }) => {
    await assert.rejects(call({ ia: "opencode", mode: "public" }, new Error("failed")), /failed/);
    const [{ options, material }] = calls;
    assert.equal(material, true);
    assert.equal(await options.readStatus(), "");
    await assert.rejects(stat(options.folder), { code: "ENOENT" });
  }));

test("refused public mode neither runs nor falls back to another mode", () =>
  withCall(async ({ call, calls }) => {
    const clone = async () => { throw new CallError("404"); };
    await assert.rejects(call({ ia: "opencode", mode: "public", folder: "/p", clone }), CallError);
    assert.equal(calls.length, 0);
  }));

test("an empty task or one with a secret is refused without repeating the value", () =>
  withCall(async ({ call, calls }) => {
    const token = `ghp_${"a".repeat(36)}`;
    await assert.rejects(call({ ia: "gemini", mode: "read", folder: "/p", task: " \n" }), CallError);
    await assert.rejects(call({ ia: "gemini", mode: "read", folder: "/p", task: `use ${token}` }), (error) => error instanceof CallError && !error.message.includes(token));
    assert.equal(calls.length, 0);
  }));
