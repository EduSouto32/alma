import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { linkInterruption } from "./linkInterruption.mjs";

for (const signal of ["SIGINT", "SIGTERM"]) {
  test(`${signal} aborts the controller`, () => {
    const proc = new EventEmitter();
    const controller = new AbortController();
    linkInterruption(controller, proc);
    proc.emit(signal);
    assert.equal(controller.signal.aborted, true);
  });
}

test("detaching removes the handlers of both signals", () => {
  const proc = new EventEmitter();
  const detach = linkInterruption(new AbortController(), proc);
  assert.equal(proc.listenerCount("SIGINT") + proc.listenerCount("SIGTERM"), 2);
  detach();
  assert.equal(proc.listenerCount("SIGINT") + proc.listenerCount("SIGTERM"), 0);
});
