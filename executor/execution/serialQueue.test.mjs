import assert from "node:assert/strict";
import { test } from "node:test";
import { createSerialQueue } from "./serialQueue.mjs";

test("runs one task at a time, in the order they were requested", async () => {
  const queue = createSerialQueue();
  const events = [];
  const task = (name, wait) => queue(async () => {
    events.push(`start ${name}`);
    await new Promise((resolve) => setTimeout(resolve, wait));
    events.push(`end ${name}`);
  });
  await Promise.all([task("a", 30), task("b", 1)]);
  assert.deepEqual(events, ["start a", "end a", "start b", "end b"]);
});

test("a task's failure rejects only whoever asked for it, and the queue goes on", async () => {
  const queue = createSerialQueue();
  const failure = queue(async () => { throw new Error("quebrou"); });
  const next = queue(async () => "ok");
  await assert.rejects(failure, /quebrou/);
  assert.equal(await next, "ok");
});
