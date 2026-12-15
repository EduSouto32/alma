import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { killTree } from "./killTree.mjs";

function fakeChild() {
  const child = new EventEmitter();
  child.pid = 4321;
  child.killed = 0;
  child.kill = () => { child.killed += 1; };
  return child;
}

function fakeTaskkill() {
  const calls = [];
  const taskkill = new EventEmitter();
  return { calls, taskkill, start: (...args) => { calls.push(args); return taskkill; } };
}

test("on Windows calls taskkill /PID <pid> /T /F and, with code 0, does not kill again", () => {
  const child = fakeChild();
  const { calls, taskkill, start } = fakeTaskkill();
  killTree(child, { platform: "win32", start });
  assert.deepEqual(calls[0].slice(0, 2), ["taskkill", ["/PID", "4321", "/T", "/F"]]);
  taskkill.emit("close", 0);
  assert.equal(child.killed, 0);
});

test("a taskkill that fails falls back to killing the process itself, except 128 (already gone)", async () => {
  const failing = fakeChild();
  const a = fakeTaskkill();
  const failure = killTree(failing, { platform: "win32", start: a.start, taskkillAttempts: 1 });
  a.taskkill.emit("close", 1);
  assert.equal(await failure, false);
  assert.equal(failing.killed, 1);

  const dead = fakeChild();
  const b = fakeTaskkill();
  const confirmed = killTree(dead, { platform: "win32", start: b.start, taskkillAttempts: 1 });
  b.taskkill.emit("close", 128);
  assert.equal(await confirmed, true);
  assert.equal(dead.killed, 0);
});

test("a taskkill that does not even start falls back to killing the process itself", async () => {
  const child = fakeChild();
  const { taskkill, start } = fakeTaskkill();
  const promise = killTree(child, { platform: "win32", start, taskkillAttempts: 1 });
  taskkill.emit("error", new Error("ENOENT"));
  assert.equal(await promise, false);
  assert.equal(child.killed, 1);
});

test("without a pid does nothing", () => {
  const child = fakeChild();
  child.pid = undefined;
  const { calls, start } = fakeTaskkill();
  killTree(child, { platform: "win32", start });
  assert.equal(calls.length, 0);
});

test("on Windows the promise only resolves when taskkill ends: true with 0 and 128, false with failure or error", async () => {
  const results = [];
  for (const [event, value, expected] of [["close", 0, true], ["close", 128, true], ["close", 1, false], ["error", new Error("ENOENT"), false]]) {
    const child = fakeChild();
    const { taskkill, start } = fakeTaskkill();
    let resolved = false;
    const promise = killTree(child, { platform: "win32", start, taskkillAttempts: 1 }).then((v) => { resolved = true; return v; });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(resolved, false, "has not finished yet");
    taskkill.emit(event, value);
    results.push([await promise, expected]);
  }
  for (const [got, expected] of results) assert.equal(got, expected);
});

test("on POSIX confirms when the group is gone, and does not confirm if it persists past the deadline", async () => {
  const child = fakeChild();
  let alive = true;
  const sendSignal = (target, signal) => {
    if (signal === "SIGKILL") return;
    if (!alive) throw Object.assign(new Error("ESRCH"), { code: "ESRCH" });
  };
  const confirmed = killTree(child, { platform: "linux", sendSignal });
  setTimeout(() => { alive = false; }, 60);
  assert.equal(await confirmed, true);

  alive = true;
  assert.equal(await killTree(child, { platform: "linux", sendSignal, confirmationTimeoutMs: 80 }), false);
});

test("on POSIX, without a group, kills the process and confirms by pid", async () => {
  const child = fakeChild();
  let alive = true;
  child.kill = () => { child.killed += 1; alive = false; };
  const sendSignal = (target, signal) => {
    if (target < 0) throw Object.assign(new Error("ESRCH"), { code: "ESRCH" });
    if (signal === 0 && !alive) throw Object.assign(new Error("ESRCH"), { code: "ESRCH" });
  };
  assert.equal(await killTree(child, { platform: "linux", sendSignal }), true);
  assert.equal(child.killed, 1);
});

test("on Windows, a taskkill that errors on a process that just exited is repeated, and the next 128 confirms", async () => {
  const child = fakeChild();
  const codes = [255, 128];
  const calls = [];
  const start = (...args) => {
    calls.push(args);
    const taskkill = new EventEmitter();
    setImmediate(() => taskkill.emit("close", codes.shift()));
    return taskkill;
  };
  assert.equal(await killTree(child, { platform: "win32", start }), true);
  assert.equal(calls.length, 2);
  assert.equal(child.killed, 0);
});
