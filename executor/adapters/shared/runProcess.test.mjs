import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { EventEmitter, once } from "node:events";
import { createServer } from "node:net";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { runProcess } from "./runProcess.mjs";

async function inFolder(body) {
  const folder = await mkdtemp(path.join(tmpdir(), "soul-agents-agy-"));
  try {
    await body(folder, path.join(folder, "registro.log"));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

// Hands the body the log streams that runProcess opens.
async function watchingTheLog(body) {
  const original = fs.createWriteStream;
  const opened = [];
  fs.createWriteStream = (...args) => {
    const stream = original(...args);
    opened.push(stream);
    return stream;
  };
  syncBuiltinESMExports();
  try {
    await body(opened);
  } finally {
    fs.createWriteStream = original;
    syncBuiltinESMExports();
  }
}

const node = (code, options = {}) => ({ comando: process.execPath, argumentos: ["-e", code], prazoEmMs: 20_000, ...options });

test("returns the exit code and stdout, and writes the full stdout and stderr to the log", () =>
  inFolder(async (folder, registro) => {
    const output = await runProcess({ ...node('console.log("hello"); console.error("error"); process.exit(3)'), cwd: folder, registro });
    assert.equal(output.codigo, 3);
    assert.equal(output.stdout.trim(), "hello");
    assert.equal(output.prazoEsgotado, false);
    const written = await readFile(registro, "utf8");
    assert.ok(written.includes("hello") && written.includes("error"));
  }));

test("the input comes closed: whoever reads stdin ends instead of waiting", () =>
  inFolder(async (folder, registro) => {
    const output = await runProcess({ ...node('process.stdin.on("end", () => console.log("closed")).resume()'), cwd: folder, registro });
    assert.equal(output.stdout.trim(), "closed");
  }));

test("an argument with shell metacharacters reaches the process whole", () =>
  inFolder(async (folder, registro) => {
    const argument = 'a; echo b && c "d" $(e)';
    const output = await runProcess({ comando: process.execPath, argumentos: ["-e", "console.log(process.argv[1])", argument], prazoEmMs: 20_000, cwd: folder, registro });
    assert.equal(output.stdout.trim(), argument);
  }));

// The grandchild is recognized by the connection it keeps, which only closes when it dies: the PID is no use, because the system reuses it.
test("kills the process and its tree", { timeout: 30_000 }, () =>
  inFolder(async (folder, registro) => {
    const server = createServer().listen(0, "127.0.0.1");
    await once(server, "listening");
    const control = new AbortController();
    const connected = once(server, "connection", { signal: AbortSignal.timeout(15_000) });
    const grandchild = `require("node:net").connect(${server.address().port}, "127.0.0.1"); setTimeout(() => {}, 60000)`;
    const parent = `require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(grandchild)}], { stdio: "ignore" }); setTimeout(() => {}, 60000)`;
    const promise = runProcess({ ...node(parent, { prazoEmMs: 60_000 }), cwd: folder, registro, sinal: control.signal });
    let connection;
    try {
      [connection] = await connected;
      const grandchildDied = new Promise((resolve) => { connection.on("error", () => {}).on("close", () => resolve(true)).resume(); });
      control.abort();
      await promise;
      const gaveUp = new Promise((resolve) => setTimeout(resolve, 5000, false).unref());
      assert.equal(await Promise.race([grandchildDied, gaveUp]), true, "the grandchild process survived");
    } finally {
      control.abort();
      await promise;
      connection?.destroy();
      server.close();
    }
  }));

test("past the deadline, orders the tree killed and reports prazoEsgotado", () =>
  inFolder(async (folder, registro) => {
    const child = fakeChild();
    const deaths = [];
    const matar = (f) => { deaths.push(f); f.emit("exit", 1); f.emit("close", 1); return Promise.resolve(true); };
    const output = await runProcess({ comando: "x", argumentos: [], cwd: folder, prazoEmMs: 20, registro, iniciar: () => child, matar });
    assert.deepEqual(deaths, [child]);
    assert.equal(output.prazoEsgotado, true);
  }));

test("after the kill, resolves only when the tree death answers, even with the child already closed", () =>
  inFolder(async (folder, registro) => {
    const child = fakeChild();
    let confirmDeath;
    let resolved = false;
    const control = new AbortController();
    const promise = runProcess({ comando: "x", argumentos: [], cwd: folder, prazoEmMs: 20_000, registro, sinal: control.signal, iniciar: () => child, matar: () => new Promise((resolve) => { confirmDeath = resolve; }) });
    promise.then(() => { resolved = true; });
    control.abort();
    child.emit("exit", 1);
    child.emit("close", 1);
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(resolved, false, "returned with the tree possibly still alive");
    confirmDeath(true);
    assert.equal((await promise).codigo, 1);
  }));

test("a tree death that never answers does not hang: the shutdown deadline resolves with the exit code", () =>
  inFolder(async (folder, registro) => {
    const child = fakeChild();
    const control = new AbortController();
    const promise = runProcess({ comando: "x", argumentos: [], cwd: folder, prazoEmMs: 20_000, registro, sinal: control.signal, prazoDeEncerramentoEmMs: 50, iniciar: () => child, matar: () => new Promise(() => {}) });
    control.abort();
    child.emit("exit", 1);
    child.emit("close", 1);
    assert.equal((await promise).codigo, 1);
  }));

test("a command that does not exist rejects instead of staying pending", () =>
  inFolder(async (folder, registro) => {
    await assert.rejects(runProcess({ comando: "comando-que-nao-existe-agy", argumentos: [], prazoEmMs: 5000, cwd: folder, registro }), /ENOENT/);
  }));

test("in-memory stdout stops at the cap and the log keeps everything", () =>
  inFolder(async (folder, registro) => {
    const output = await runProcess({ ...node('process.stdout.write("x".repeat(5000))'), cwd: folder, registro, tetoDoStdout: 1000 });
    assert.equal(output.stdout.length, 1000);
    assert.equal((await readFile(registro, "utf8")).length, 5000);
  }));

test("success after the process exit deadline is not an error: whoever already exited is not killed", () =>
  inFolder(async (folder, registro) => {
    // the parent exits at once, the grandchild keeps stdout open past the deadline; "exit" comes before the deadline and "close" after
    const parent = 'require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 1500)"], { stdio: "inherit" }).unref(); console.log("ok")';
    const output = await runProcess({ ...node(parent, { prazoEmMs: 500 }), cwd: folder, registro });
    assert.equal(output.prazoEsgotado, false);
    assert.equal(output.codigo, 0);
    assert.equal(output.stdout.trim(), "ok");
  }));

test("after the kill, the second deadline destroys the streams and resolves with prazoEsgotado", () =>
  inFolder(async (folder, registro) => {
    const output = await runProcess({ ...node("setTimeout(() => {}, 60000)", { prazoEmMs: 300 }), cwd: process.cwd(), registro, prazoDeEncerramentoEmMs: 0 });
    assert.equal(output.prazoEsgotado, true);
    assert.equal(output.codigo, null);
  }));

test("a spawn that throws synchronously rejects and does not leave the log open", () =>
  inFolder(async (folder, registro) => {
    await assert.rejects(runProcess({ comando: process.execPath, argumentos: ["a\0b"], prazoEmMs: 5000, cwd: folder, registro }), /null bytes|ERR_INVALID_ARG_VALUE/);
  }));

const spawnThatThrows = (error) => () => { throw error; };

test("a synchronous spawn that throws only rejects, with the original error, after the log closes", () =>
  inFolder((folder, registro) =>
    watchingTheLog(async (opened) => {
      const spawnError = new Error("spawn failed");
      const promise = runProcess({ comando: "x", argumentos: [], cwd: folder, prazoEmMs: 5000, registro, iniciar: spawnThatThrows(spawnError) });
      await assert.rejects(promise, (error) => error === spawnError);
      assert.equal(opened.length, 1);
      assert.equal(opened[0].closed, true);
    })));

test("a command that does not exist only rejects after the log closes", () =>
  inFolder((folder, registro) =>
    watchingTheLog(async (opened) => {
      await assert.rejects(runProcess({ comando: "comando-que-nao-existe-agy", argumentos: [], prazoEmMs: 5000, cwd: folder, registro }), { code: "ENOENT" });
      assert.equal(opened.length, 1);
      assert.equal(opened[0].closed, true);
    })));

test("a log that cannot be opened: the throwing spawn rejects with the spawn error, without a stray exception", () =>
  inFolder((folder) =>
    watchingTheLog(async (opened) => {
      const spawnError = new Error("spawn failed");
      const registro = path.join(folder, "nao-existe", "registro.log");
      const promise = runProcess({ comando: "x", argumentos: [], cwd: folder, prazoEmMs: 5000, registro, iniciar: spawnThatThrows(spawnError) });
      await assert.rejects(promise, (error) => error === spawnError);
      assert.equal(opened[0].closed, true);
    })));

test("a failure after the log has already closed rejects at once, instead of staying pending", () =>
  inFolder((folder) =>
    watchingTheLog(async (opened) => {
      const child = fakeChild();
      const registro = path.join(folder, "nao-existe", "registro.log");
      const promise = runProcess({ comando: "x", argumentos: [], cwd: folder, prazoEmMs: 20_000, registro, iniciar: () => child, matar: () => {} });
      await new Promise((resolve) => opened[0].once("close", resolve));
      child.emit("close", null);
      await assert.rejects(promise, { code: "ENOENT" });
    })));

test("a log that cannot be written (it is a folder) rejects the promise", () =>
  inFolder(async (folder) => {
    await assert.rejects(runProcess({ ...node('console.log("x")'), cwd: folder, registro: folder }), /EISDIR|EPERM|EACCES/);
  }));

test("exited early and a grandchild holds stdout: resolves right after the exit, without waiting the whole deadline", () =>
  inFolder(async (folder, registro) => {
    const parent = 'require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 20000)"], { stdio: "inherit" }).unref(); console.log("ok")';
    const start = Date.now();
    const output = await runProcess({ ...node(parent, { prazoEmMs: 60000 }), cwd: process.cwd(), registro, prazoDeEncerramentoEmMs: 300 });
    assert.ok(Date.now() - start < 10000, `took ${Date.now() - start} ms`);
    assert.equal(output.prazoEsgotado, false);
    assert.equal(output.codigo, 0);
  }));

test("exited with 0 but a grandchild holds stdout forever: the second deadline resolves with the exit code", () =>
  inFolder(async (folder, registro) => {
    const parent = 'require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "inherit" }).unref(); console.log("ok")';
    const output = await runProcess({ ...node(parent, { prazoEmMs: 400 }), cwd: process.cwd(), registro, prazoDeEncerramentoEmMs: 300 });
    assert.equal(output.prazoEsgotado, false);
    assert.equal(output.codigo, 0);
    assert.equal(output.stdout.trim(), "ok");
  }));

test("an aborted signal during the run kills the process and resolves without prazoEsgotado", () =>
  inFolder(async (folder, registro) => {
    const control = new AbortController();
    setTimeout(() => control.abort(), 300);
    const start = Date.now();
    const output = await runProcess({ ...node("setTimeout(() => {}, 60000)"), cwd: folder, registro, sinal: control.signal });
    assert.equal(output.prazoEsgotado, false);
    assert.notEqual(output.codigo, 0);
    assert.ok(Date.now() - start < 15_000, "did not wait the whole deadline");
  }));

test("an already aborted signal does not even start the process", () =>
  inFolder(async (folder, registro) => {
    const output = await runProcess({ ...node('require("fs").writeFileSync("rodou.txt", "x")'), cwd: folder, registro, sinal: AbortSignal.abort() });
    assert.deepEqual(output, { codigo: null, stdout: "", prazoEsgotado: false });
    await assert.rejects(readFile(path.join(folder, "rodou.txt")), { code: "ENOENT" });
  }));

test("the given input reaches the process stdin whole, with accents and without a command line limit", () =>
  inFolder(async (folder, registro) => {
    const entrada = `ação\n${"x".repeat(200_000)}`;
    const code = 'let t = ""; process.stdin.setEncoding("utf8").on("data", (p) => (t += p)).on("end", () => console.log(t.length + ":" + t.slice(0, 4)))';
    const output = await runProcess({ ...node(code), cwd: folder, registro, entrada });
    assert.equal(output.stdout.trim(), `${entrada.length}:ação`);
  }));

test("a process that exits without reading the input (EPIPE) is not a failure: it returns its code", () =>
  inFolder(async (folder, registro) => {
    const output = await runProcess({ ...node("process.exit(4)"), cwd: folder, registro, entrada: "y".repeat(5_000_000) });
    assert.equal(output.codigo, 4);
  }));

function fakeChild() {
  const child = new EventEmitter();
  child.pid = 123;
  child.stdin = new PassThrough();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  return child;
}

test("a stdin error that is not EPIPE/EOF kills the tree if the process has not exited yet", () =>
  inFolder(async (folder, registro) => {
    const child = fakeChild();
    const deaths = [];
    const promise = runProcess({ comando: "x", argumentos: [], cwd: folder, prazoEmMs: 20_000, registro, entrada: "e", iniciar: () => child, matar: (f) => deaths.push(f) });
    child.stdin.emit("error", Object.assign(new Error("disk"), { code: "EIO" }));
    assert.equal(deaths.length, 1);
    child.stdout.end();
    child.stderr.end();
    child.emit("close", null);
    await assert.rejects(promise, /disk/);
  }));

test("a stdin error after the process exits does not kill the tree", () =>
  inFolder(async (folder, registro) => {
    const child = fakeChild();
    const deaths = [];
    const promise = runProcess({ comando: "x", argumentos: [], cwd: folder, prazoEmMs: 20_000, registro, entrada: "e", iniciar: () => child, matar: (f) => deaths.push(f) });
    child.emit("exit", 0);
    child.stdin.emit("error", Object.assign(new Error("disk"), { code: "EIO" }));
    assert.equal(deaths.length, 0);
    child.stdout.end();
    child.stderr.end();
    child.emit("close", 0);
    await assert.rejects(promise, /disk/);
  }));

test("stdin EPIPE and EOF neither kill the tree nor become a failure", () =>
  inFolder(async (folder, registro) => {
    const child = fakeChild();
    const deaths = [];
    const promise = runProcess({ comando: "x", argumentos: [], cwd: folder, prazoEmMs: 20_000, registro, entrada: "e", iniciar: () => child, matar: (f) => deaths.push(f) });
    child.stdin.emit("error", Object.assign(new Error("a"), { code: "EPIPE" }));
    child.stdin.emit("error", Object.assign(new Error("b"), { code: "EOF" }));
    child.stdout.end();
    child.stderr.end();
    child.emit("close", 0);
    assert.equal((await promise).codigo, 0);
    assert.equal(deaths.length, 0);
  }));

// On Windows, Node restores system variables on its own (PATH, TEMP...): what is proven is that the parent's variable does not pass.
test("with a given environment, the child process does not inherit the parent's variables", () =>
  inFolder(async (folder, registro) => {
    process.env.ALMA_TESTE_HERDADA = "do pai";
    try {
      const code = "console.log(JSON.stringify([process.env.ALMA_TESTE_AMBIENTE ?? null, process.env.ALMA_TESTE_HERDADA ?? null]))";
      const output = await runProcess({ ...node(code), cwd: folder, registro, ambiente: { ALMA_TESTE_AMBIENTE: "isolado" } });
      assert.equal(output.codigo, 0);
      assert.deepEqual(JSON.parse(output.stdout), ["isolado", null]);
    } finally {
      delete process.env.ALMA_TESTE_HERDADA;
    }
  }));

test("without a given environment, does not pass env to spawn; with one, passes the exact object through", () =>
  inFolder(async (folder, registro) => {
    const optionsWithoutEnv = await captureSpawnOptions(folder, registro);
    assert.equal("env" in optionsWithoutEnv, false);

    const ambiente = { APENAS_ESTA: "1" };
    const optionsWithEnv = await captureSpawnOptions(folder, registro, ambiente);
    assert.equal(optionsWithEnv.env, ambiente);
  }));

async function captureSpawnOptions(folder, registro, ambiente) {
  let receivedOptions;
  const child = fakeChild();
  const promise = runProcess({
    comando: "x", argumentos: [], cwd: folder, prazoEmMs: 5000, registro, ambiente,
    iniciar: (_command, _args, options) => { receivedOptions = options; return child; },
  });
  child.stdout.end();
  child.stderr.end();
  child.emit("close", 0);
  await promise;
  return receivedOptions;
}

test("aoLerStderr receives stderr while the process runs, and it keeps going to the log", () =>
  inFolder(async (folder, registro) => {
    const control = new AbortController();
    const start = Date.now();
    const output = await runProcess({
      ...node('console.error("quota ran out"); setTimeout(() => {}, 60_000)'), cwd: folder, registro, prazoEmMs: 50_000, sinal: control.signal,
      aoLerStderr: (chunk) => { if (chunk.includes("ran out")) control.abort(); },
    });
    assert.equal(output.prazoEsgotado, false);
    assert.ok(Date.now() - start < 40_000);
    assert.match(await readFile(registro, "utf8"), /quota ran out/);
  }));
