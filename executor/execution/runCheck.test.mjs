import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { killTree } from "../adapters/shared/killTree.mjs";
import { runCheck } from "./runCheck.mjs";

async function withFolder(body) {
  const folder = await mkdtemp(path.join(tmpdir(), "soul-agents-check-"));
  try {
    await body(folder, path.join(folder, "check.log"));
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 3 });
  }
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function waitUntilDead(pid, until = 5000) {
  for (let waited = 0; alive(pid) && waited < until; waited += 100) await new Promise((resolve) => setTimeout(resolve, 100));
  return !alive(pid);
}
const nodeCommand = (file) => `"${process.execPath}" "${file}"`;

test("returns the code and writes the command and the whole output to the log", () =>
  withFolder(async (folder, log) => {
    const script = path.join(folder, "c.mjs");
    await writeFile(script, 'console.log("ola"); console.error("erro"); process.exit(3);');
    const result = await runCheck({ comando: nodeCommand(script), cwd: folder, log });
    assert.deepEqual(result, { codigo: 3, prazoEsgotado: false, abortado: false });
    const written = await readFile(log, "utf8");
    assert.ok(written.startsWith("$ ") && written.includes("ola") && written.includes("erro"));
  }));

test("past the deadline: kills the process and its grandchild, and resolves with prazoEsgotado", () =>
  withFolder(async (folder, log) => {
    const script = path.join(folder, "pai.mjs");
    await writeFile(script, [
      'import { spawn } from "node:child_process";',
      'import { writeFileSync } from "node:fs";',
      'const neto = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });',
      'writeFileSync("neto.pid", String(neto.pid));',
      "setTimeout(() => {}, 60000);",
    ].join("\n"));
    const result = await runCheck({ comando: nodeCommand(script), cwd: folder, log, prazoEmMs: 1500 });
    assert.equal(result.prazoEsgotado, true);
    assert.equal(result.abortado, false);
    const grandchild = Number(await readFile(path.join(folder, "neto.pid"), "utf8"));
    assert.equal(await waitUntilDead(grandchild), true, "the grandchild also died");
  }));

test("an aborted signal kills the tree and resolves with abortado, without waiting for the deadline", () =>
  withFolder(async (folder, log) => {
    const script = path.join(folder, "lento.mjs");
    await writeFile(script, "setTimeout(() => {}, 60000);");
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 400);
    const started = Date.now();
    const result = await runCheck({ comando: nodeCommand(script), cwd: folder, log, sinal: controller.signal });
    assert.equal(result.abortado, true);
    assert.equal(result.prazoEsgotado, false);
    assert.ok(Date.now() - started < 15_000);
  }));

test("an already-aborted signal does not start the check", () =>
  withFolder(async (folder, log) => {
    const result = await runCheck({
      comando: "x", cwd: folder, log, sinal: AbortSignal.abort(),
      iniciar: () => assert.fail("should not start"),
    });
    assert.deepEqual(result, { codigo: null, prazoEsgotado: false, abortado: true });
  }));

test("if the kill does not let the exit arrive, the second deadline resolves with prazoEsgotado", () =>
  withFolder(async (folder, log) => {
    const script = path.join(folder, "teimoso.mjs");
    await writeFile(script, "setTimeout(() => {}, 60000);");
    let child;
    const result = await runCheck({
      comando: nodeCommand(script), cwd: folder, log, prazoEmMs: 300, prazoDeEncerramentoEmMs: 300,
      matar: (processo) => { child = processo; }, // the kill "fails"
    });
    assert.deepEqual(result, { codigo: null, prazoEsgotado: true, abortado: false });
    killTree(child); // the test itself cleans up the process left over
    assert.equal(await waitUntilDead(child.pid), true);
  }));

test("aborted, only resolves when the tree kill answers, even with the exit already received", () =>
  withFolder(async (folder, log) => {
    const child = new EventEmitter();
    const controller = new AbortController();
    let confirmKill;
    let resolved = false;
    const promise = runCheck({
      comando: "x", cwd: folder, log, sinal: controller.signal, iniciar: () => child,
      matar: () => new Promise((resolve) => { confirmKill = resolve; }),
    });
    promise.then(() => { resolved = true; });
    controller.abort();
    child.emit("exit", 1);
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(resolved, false, "resolved with the tree possibly still alive");
    confirmKill(true);
    assert.deepEqual(await promise, { codigo: 1, prazoEsgotado: false, abortado: true });
  }));

test("a tree kill that never answers does not hang: the shutdown deadline resolves with the exit code", () =>
  withFolder(async (folder, log) => {
    const child = new EventEmitter();
    const controller = new AbortController();
    const promise = runCheck({
      comando: "x", cwd: folder, log, sinal: controller.signal, prazoDeEncerramentoEmMs: 50,
      iniciar: () => child, matar: () => new Promise(() => {}),
    });
    controller.abort();
    child.emit("exit", 1);
    assert.deepEqual(await promise, { codigo: 1, prazoEsgotado: false, abortado: true });
  }));

test("error followed by exit rejects only once and does not close the log twice", () =>
  withFolder(async (folder, log) => {
    const child = new EventEmitter();
    const error = new Error("never started");
    const promise = runCheck({ comando: "x", cwd: folder, log, iniciar: () => child });
    child.emit("error", error);
    child.emit("exit", 1);
    child.emit("error", error);
    await assert.rejects(promise, (received) => received === error);
  }));

test("a spawn that throws synchronously rejects and closes the log", () =>
  withFolder(async (folder, log) => {
    await assert.rejects(runCheck({ comando: "x", cwd: folder, log, iniciar: () => { throw new Error("sem processo"); } }), /sem processo/);
  }));
