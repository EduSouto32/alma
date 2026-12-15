import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { ExecutionError } from "./executionError.mjs";
import { LOCK_FILE, processIsAlive, lockExecution } from "./lockExecution.mjs";

let root;
let counter = 0;
before(async () => {
  root = await mkdtemp(path.join(tmpdir(), "trava-"));
});
after(() => rm(root, { recursive: true, force: true }));

async function newFolder() {
  const folder = path.join(root, String(counter++));
  await mkdir(folder);
  return folder;
}

const alive = () => true;
const dead = () => false;

test("creates the lock with pid, instant and token and removes it on release", async () => {
  const folder = await newFolder();
  const { liberar } = await lockExecution(folder, { pid: 4321, agora: () => new Date("2026-01-02T03:04:05.000Z") });
  const written = JSON.parse(await readFile(path.join(folder, LOCK_FILE), "utf8"));
  assert.equal(written.pid, 4321);
  assert.equal(written.instante, "2026-01-02T03:04:05.000Z");
  assert.ok(written.token);
  await liberar();
  assert.deepEqual(await readdir(folder), []);
});

test("refuses, with the pid and the path, when the owner is alive", async () => {
  const folder = await newFolder();
  await lockExecution(folder, { pid: 777 });
  await assert.rejects(lockExecution(folder, { processoVivo: alive }), (error) => {
    assert.ok(error instanceof ExecutionError);
    assert.match(error.message, /777/);
    assert.ok(error.message.includes(path.join(folder, LOCK_FILE)));
    return true;
  });
});

test("takes over the lock of a dead process", async () => {
  const folder = await newFolder();
  await lockExecution(folder, { pid: 777 });
  const { liberar } = await lockExecution(folder, { processoVivo: dead, pid: 888 });
  assert.equal(JSON.parse(await readFile(path.join(folder, LOCK_FILE), "utf8")).pid, 888);
  await liberar();
  assert.deepEqual(await readdir(folder), []);
});

for (const [name, text] of [["empty", ""], ["unreadable", "{não é json"], ["without token", '{"pid":5}'], ["without pid", '{"token":"x"}']]) {
  test(`refuses a ${name} lock without taking it over`, async () => {
    const folder = await newFolder();
    await writeFile(path.join(folder, LOCK_FILE), text);
    await assert.rejects(lockExecution(folder, { processoVivo: dead }), (error) => error instanceof ExecutionError && /unreadable or empty/.test(error.message));
    assert.equal(await readFile(path.join(folder, LOCK_FILE), "utf8"), text);
  });
}

test("releasing does not remove a lock that now belongs to someone else", async () => {
  const folder = await newFolder();
  const first = await lockExecution(folder, { pid: 1 });
  const lockPath = path.join(folder, LOCK_FILE);
  await rm(lockPath);
  await lockExecution(folder, { pid: 2 });
  await first.liberar();
  assert.equal(JSON.parse(await readFile(lockPath, "utf8")).pid, 2);
});

test("releasing without the lock in place does not fail", async () => {
  const folder = await newFolder();
  const { liberar } = await lockExecution(folder);
  await rm(path.join(folder, LOCK_FILE));
  await liberar();
});

test("processIsAlive: the process itself is alive and an ended pid is not", async () => {
  assert.equal(processIsAlive(process.pid), true);
  const child = spawn(process.execPath, ["-e", ""]);
  await new Promise((resolve) => child.on("exit", resolve));
  assert.equal(processIsAlive(child.pid), false);
});

const LOCK_URL = new URL("./lockExecution.mjs", import.meta.url).href;
const CHILD_SCRIPT = `
const { lockExecution } = await import(${JSON.stringify(LOCK_URL)});
const [folder, target] = process.argv.slice(1);
while (Date.now() < Number(target)) {}
try {
  const lock = await lockExecution(folder);
  console.log("won");
  process.stdin.resume();
  process.stdin.on("end", () => lock.liberar().then(() => process.exit(0)));
} catch (error) {
  console.log("refused:" + error.name);
  process.exit(0);
}`;

test("real race between child processes for the same dead lock: only one takes it over", async () => {
  const folder = await newFolder();
  const deadChild = spawn(process.execPath, ["-e", ""]);
  await new Promise((resolve) => deadChild.on("exit", resolve));
  await writeFile(path.join(folder, LOCK_FILE), JSON.stringify({ pid: deadChild.pid, instante: "2026-01-01T00:00:00.000Z", token: "antigo" }));

  const target = Date.now() + 1500;
  const children = Array.from({ length: 6 }, () => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", CHILD_SCRIPT, folder, String(target)], { stdio: ["pipe", "pipe", "inherit"] });
    const output = new Promise((resolve) => {
      let text = "";
      child.stdout.on("data", (chunk) => {
        text += chunk;
        if (text.includes("\n")) resolve(text.trim());
      });
      child.on("exit", () => resolve(text.trim()));
    });
    const exited = new Promise((resolve) => child.on("exit", resolve));
    return { child, output, exited };
  });

  try {
    const results = await Promise.all(children.map((f) => f.output));
    assert.equal(results.filter((r) => r === "won").length, 1, `results: ${results.join(", ")}`);
    assert.equal(results.filter((r) => r === "refused:ExecutionError").length, 5, `results: ${results.join(", ")}`);
    const owner = JSON.parse(await readFile(path.join(folder, LOCK_FILE), "utf8"));
    assert.notEqual(owner.token, "antigo");
  } finally {
    for (const { child } of children) child.stdin.end();
    await Promise.all(children.map((f) => f.exited));
  }
  assert.deepEqual(await readdir(folder), [], "the winner's lock was released; neither the guard nor .morta remained");
});

test("refuses when another taking is in progress (guard present), without touching the dead lock", async () => {
  const folder = await newFolder();
  await lockExecution(folder, { pid: 777 });
  await writeFile(path.join(folder, `${LOCK_FILE}.tomada`), "999");
  await assert.rejects(lockExecution(folder, { processoVivo: dead }), (error) => error instanceof ExecutionError && /taking the lock/.test(error.message));
  assert.equal(JSON.parse(await readFile(path.join(folder, LOCK_FILE), "utf8")).pid, 777);
});

test("a guard removed from outside during the taking does not hide the reason for the refusal", async () => {
  const folder = await newFolder();
  await lockExecution(folder, { pid: 777 });
  let queries = 0;
  const revivesOnSecond = () => {
    queries += 1;
    if (queries === 1) return false;
    rmSync(path.join(folder, `${LOCK_FILE}.tomada`));
    return true;
  };
  await assert.rejects(lockExecution(folder, { processoVivo: revivesOnSecond }), (error) => error instanceof ExecutionError && /777/.test(error.message));
});
