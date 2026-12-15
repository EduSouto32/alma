import assert from "node:assert/strict";
import { test } from "node:test";
import { attachUnrequestedFiles } from "./attachUnrequestedFiles.mjs";
import { AdapterOutputError } from "./adapterErrors.mjs";

test("puts what changed without being asked into the adapter error", async () => {
  const error = new AdapterOutputError("claude", 1, "r.log");
  await attachUnrequestedFiles(error, async () => ["a.js"]);
  assert.deepEqual(error.unrequestedFiles, ["a.js"]);
});

test("if reading the status fails, the cause goes in the message and the original error stays the same", async () => {
  const error = new AdapterOutputError("agy", 7, "r.log");
  await attachUnrequestedFiles(error, async () => { throw new Error("git failed"); });
  assert.match(error.message, /code 7/);
  assert.match(error.message, /git failed/);
  assert.deepEqual(error.unrequestedFiles, []);
});

test("an error that is not from the adapter stays intact and does not even read the status", async () => {
  const error = new Error("other");
  await attachUnrequestedFiles(error, async () => assert.fail("should not read the status"));
  assert.equal(error.message, "other");
});
