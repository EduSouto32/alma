import assert from "node:assert/strict";
import { test } from "node:test";
import { planForTest, partForTest } from "../plan/planForTest.mjs";
import { createRecordWriter } from "./recordWriter.mjs";
import { createExecutionRecord } from "./executionRecord.mjs";

const initialRecord = () =>
  createExecutionRecord({
    id: "20260105-030409-a1b2",
    plan: planForTest([partForTest("a"), partForTest("b")]),
    base: "abc",
    start: "2026-01-05T03:04:09Z",
  });
const now = () => new Date("2026-01-05T03:05:00Z");
const noWait = async () => {};

function writerWith(writeFn, options = {}) {
  return createRecordWriter({ folder: "folder", record: initialRecord(), now, write: writeFn, wait: noWait, ...options });
}

test("changePart applies the transition, writes the new record and returns it in record()", async () => {
  const written = [];
  const writer = writerWith(async (folder, record) => { written.push([folder, record]); });
  const after = await writer.changePart("a", "running", { log: "a.log" });
  assert.equal(after.parts[0].state, "running");
  assert.equal(writer.record(), after);
  assert.deepEqual(written, [["folder", after]]);
});

test("append puts new fields in the record without touching the parts", async () => {
  const writer = writerWith(async () => {});
  const after = await writer.append({ status: "completed" });
  assert.equal(after.status, "completed");
  assert.equal(after.parts.length, 2);
});

test("writes requested together happen one at a time, in the order requested", async () => {
  const events = [];
  let concurrent = 0;
  let max = 0;
  const write = async (_folder, record) => {
    max = Math.max(max, ++concurrent);
    events.push(record.parts.map((part) => part.state).join());
    await new Promise((resolve) => setTimeout(resolve, 20));
    concurrent--;
  };
  const writer = writerWith(write);
  await Promise.all([writer.changePart("a", "running"), writer.changePart("b", "running"), writer.changePart("a", "done")]);
  assert.equal(max, 1);
  assert.deepEqual(events, ["running,pending", "running,running", "done,running"]);
});

test("a write that fails is tried again and counts once it passes", async () => {
  let calls = 0;
  const writer = writerWith(async () => { if (++calls < 3) throw new Error("locked"); });
  await writer.changePart("a", "running");
  assert.equal(calls, 3);
  assert.equal(writer.record().parts[0].state, "running");
});

test("without success in the attempts, the error propagates and the memory stays at the last record written", async () => {
  let calls = 0;
  const writer = writerWith(async () => { calls++; throw new Error("disco full"); }, { attempts: 2 });
  const before = writer.record();
  await assert.rejects(writer.changePart("a", "running"), /disco full/);
  assert.equal(calls, 2);
  assert.equal(writer.record(), before);
});

test("a write that failed does not block the following ones in the queue", async () => {
  let fail = true;
  const writer = writerWith(async () => { if (fail) throw new Error("failed"); }, { attempts: 1 });
  await assert.rejects(writer.changePart("a", "running"));
  fail = false;
  await writer.changePart("a", "running");
  assert.equal(writer.record().parts[0].state, "running");
});

test("an invalid transition propagates without writing anything", async () => {
  const writer = writerWith(async () => assert.fail("should not write"));
  await assert.rejects(writer.changePart("a", "done"), /invalid state transition/);
});

test("noteWait writes the reason on the pending part and keeps it pending", async () => {
  const written = [];
  const writer = writerWith(async (folder, record) => { written.push(record); });
  const after = await writer.noteWait("a", "Gemini at the quota limit");
  assert.deepEqual([after.parts[0].state, after.parts[0].summary, after.parts[0].attempts], ["pending", "Gemini at the quota limit", 0]);
  assert.equal(written.length, 1);
});

test("changePart passes worktree and sha through to the record", async () => {
  const writer = writerWith(async () => {});
  const worktree = { folder: "p", branch: "soul-agents/e/a", base: "abc", attempt: 2 };
  await writer.changePart("a", "running", { log: "a.log", worktree });
  const after = await writer.changePart("a", "awaiting-review", { sha: "def" });
  assert.deepEqual([after.parts[0].worktree, after.parts[0].sha], [worktree, "def"]);
});

test("changePart passes executor and switchReason through to the record", async () => {
  const writer = writerWith(async () => {});
  await writer.changePart("a", "running", { executor: "implementer", switchReason: "gemini at the quota limit" });
  const after = await writer.changePart("a", "done");
  assert.deepEqual([after.parts[0].executor, after.parts[0].switchReason], ["implementer", "gemini at the quota limit"]);
});
