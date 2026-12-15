import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { killTree } from "./killTree.mjs";

function fakeChild() {
  const child = new EventEmitter();
  child.pid = 4321;
  child.matou = 0;
  child.kill = () => { child.matou += 1; };
  return child;
}

function fakeTaskkill() {
  const chamadas = [];
  const taskkill = new EventEmitter();
  return { chamadas, taskkill, iniciar: (...args) => { chamadas.push(args); return taskkill; } };
}

test("on Windows calls taskkill /PID <pid> /T /F and, with code 0, does not kill again", () => {
  const child = fakeChild();
  const { chamadas, taskkill, iniciar } = fakeTaskkill();
  killTree(child, { plataforma: "win32", iniciar });
  assert.deepEqual(chamadas[0].slice(0, 2), ["taskkill", ["/PID", "4321", "/T", "/F"]]);
  taskkill.emit("close", 0);
  assert.equal(child.matou, 0);
});

test("a taskkill that fails falls back to killing the process itself, except 128 (already gone)", async () => {
  const failing = fakeChild();
  const a = fakeTaskkill();
  const failure = killTree(failing, { plataforma: "win32", iniciar: a.iniciar, tentativasDoTaskkill: 1 });
  a.taskkill.emit("close", 1);
  assert.equal(await failure, false);
  assert.equal(failing.matou, 1);

  const dead = fakeChild();
  const b = fakeTaskkill();
  const confirmed = killTree(dead, { plataforma: "win32", iniciar: b.iniciar, tentativasDoTaskkill: 1 });
  b.taskkill.emit("close", 128);
  assert.equal(await confirmed, true);
  assert.equal(dead.matou, 0);
});

test("a taskkill that does not even start falls back to killing the process itself", async () => {
  const child = fakeChild();
  const { taskkill, iniciar } = fakeTaskkill();
  const promise = killTree(child, { plataforma: "win32", iniciar, tentativasDoTaskkill: 1 });
  taskkill.emit("error", new Error("ENOENT"));
  assert.equal(await promise, false);
  assert.equal(child.matou, 1);
});

test("without a pid does nothing", () => {
  const child = fakeChild();
  child.pid = undefined;
  const { chamadas, iniciar } = fakeTaskkill();
  killTree(child, { plataforma: "win32", iniciar });
  assert.equal(chamadas.length, 0);
});

test("on Windows the promise only resolves when taskkill ends: true with 0 and 128, false with failure or error", async () => {
  const results = [];
  for (const [event, value, expected] of [["close", 0, true], ["close", 128, true], ["close", 1, false], ["error", new Error("ENOENT"), false]]) {
    const child = fakeChild();
    const { taskkill, iniciar } = fakeTaskkill();
    let resolved = false;
    const promise = killTree(child, { plataforma: "win32", iniciar, tentativasDoTaskkill: 1 }).then((v) => { resolved = true; return v; });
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
  const sinalizar = (target, signal) => {
    if (signal === "SIGKILL") return;
    if (!alive) throw Object.assign(new Error("ESRCH"), { code: "ESRCH" });
  };
  const confirmed = killTree(child, { plataforma: "linux", sinalizar });
  setTimeout(() => { alive = false; }, 60);
  assert.equal(await confirmed, true);

  alive = true;
  assert.equal(await killTree(child, { plataforma: "linux", sinalizar, prazoDeConfirmacaoEmMs: 80 }), false);
});

test("on POSIX, without a group, kills the process and confirms by pid", async () => {
  const child = fakeChild();
  let alive = true;
  child.kill = () => { child.matou += 1; alive = false; };
  const sinalizar = (target, signal) => {
    if (target < 0) throw Object.assign(new Error("ESRCH"), { code: "ESRCH" });
    if (signal === 0 && !alive) throw Object.assign(new Error("ESRCH"), { code: "ESRCH" });
  };
  assert.equal(await killTree(child, { plataforma: "linux", sinalizar }), true);
  assert.equal(child.matou, 1);
});

test("on Windows, a taskkill that errors on a process that just exited is repeated, and the next 128 confirms", async () => {
  const child = fakeChild();
  const codes = [255, 128];
  const chamadas = [];
  const iniciar = (...args) => {
    chamadas.push(args);
    const taskkill = new EventEmitter();
    setImmediate(() => taskkill.emit("close", codes.shift()));
    return taskkill;
  };
  assert.equal(await killTree(child, { plataforma: "win32", iniciar }), true);
  assert.equal(chamadas.length, 2);
  assert.equal(child.matou, 0);
});
