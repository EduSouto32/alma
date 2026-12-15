import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { withLockedExecution } from "./withLockedExecution.mjs";
import { ExecutionError } from "./executionError.mjs";
import { LOCK_FILE } from "./lockExecution.mjs";

let folder;
before(async () => { folder = await mkdtemp(path.join(tmpdir(), "with-lock-")); });
after(() => rm(folder, { recursive: true, force: true }));

test("holds the lock during the step, releases it at the end and returns the result", async () => {
  const lockPath = path.join(folder, LOCK_FILE);
  const result = await withLockedExecution(folder, async () => {
    assert.equal(existsSync(lockPath), true);
    return 42;
  });
  assert.equal(result, 42);
  assert.equal(existsSync(lockPath), false);
});

test("the step's error propagates and the lock is released anyway", async () => {
  await assert.rejects(withLockedExecution(folder, async () => { throw new RangeError("went wrong"); }), RangeError);
  assert.equal(existsSync(path.join(folder, LOCK_FILE)), false);
});

test("the lock of a live process refuses and the step does not run", async () => {
  const lockPath = path.join(folder, LOCK_FILE);
  await writeFile(lockPath, JSON.stringify({ pid: process.pid, instant: new Date().toISOString(), token: "other" }));
  let ran = false;
  await assert.rejects(withLockedExecution(folder, async () => { ran = true; }), ExecutionError);
  assert.equal(ran, false);
  await rm(lockPath);
});

/** Swaps the lock file for a folder: releasing the lock now fails (EISDIR). */
async function spoilTheLock() {
  const lockPath = path.join(folder, LOCK_FILE);
  await rm(lockPath);
  await mkdir(lockPath);
  return lockPath;
}

test("a failure to release the lock becomes a warning and the step's result stays the same", async () => {
  const warnings = [];
  let lockPath;
  const result = await withLockedExecution(folder, async () => { lockPath = await spoilTheLock(); return 7; }, (line) => warnings.push(line));
  assert.equal(result, 7);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /could not release the lock/);
  await rm(lockPath, { recursive: true });
});

test("a failure to release the lock becomes a warning and the step's original error stays", async () => {
  const warnings = [];
  let lockPath;
  await assert.rejects(
    withLockedExecution(folder, async () => { lockPath = await spoilTheLock(); throw new RangeError("original"); }, (line) => warnings.push(line)),
    (error) => error instanceof RangeError && error.message === "original",
  );
  assert.equal(warnings.length, 1);
  await rm(lockPath, { recursive: true });
});

test("an execution that does not exist is refused with its name and folder, without running the step or creating anything", async () => {
  const absent = path.join(folder, "does-not-exist");
  let ran = false;
  await assert.rejects(
    withLockedExecution(absent, async () => { ran = true; }),
    (error) => error instanceof ExecutionError && error.message === `execution does-not-exist does not exist in ${folder}`,
  );
  assert.equal(ran, false);
  assert.equal(existsSync(absent), false);
});
