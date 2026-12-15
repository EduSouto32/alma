import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { planForTest } from "../plan/planForTest.mjs";
import { ExecutionError } from "./executionError.mjs";
import { writeRecord } from "./writeRecord.mjs";
import { RECORD_FILE, updatePartState, createExecutionRecord } from "./executionRecord.mjs";

let root;
before(async () => {
  root = await mkdtemp(path.join(tmpdir(), "soul-agents-write-record-"));
});
after(() => rm(root, { recursive: true, force: true, maxRetries: 3 }));

const baseRecord = createExecutionRecord({
  id: "20260105-030409-a1b2",
  plano: planForTest(),
  base: "main",
  inicio: "2026-01-05T03:04:09Z",
});

test("writes <folder>/execucao.json creating the folder when it does not exist, leaving no temporary file", async () => {
  const folder = path.join(root, "nova", "exec-1");
  const destination = await writeRecord(folder, baseRecord);

  assert.equal(destination, path.join(folder, RECORD_FILE));
  assert.deepEqual(await readdir(folder), [RECORD_FILE]);
  const read = JSON.parse(await readFile(destination, "utf8"));
  assert.deepEqual(read, baseRecord);
});

test("replaces the previous write with the whole new record, leaving no temporary file", async () => {
  const folder = path.join(root, "substituir");
  await writeRecord(folder, baseRecord);

  const updated = updatePartState(baseRecord, {
    parte: "a",
    estado: "rodando",
    instante: "2026-01-05T03:05:00Z",
    log: "logs/a.log",
  });
  await writeRecord(folder, updated);

  assert.deepEqual(await readdir(folder), [RECORD_FILE]);
  const read = JSON.parse(await readFile(path.join(folder, RECORD_FILE), "utf8"));
  assert.deepEqual(read, updated);
  assert.equal(read.partes[0].estado, "rodando");
});

test("when the swap fails, the error propagates and no temporary file is left in the folder", async () => {
  const folder = path.join(root, "falha");
  await mkdir(path.join(folder, RECORD_FILE), { recursive: true }); // a folder in place of the file makes the rename fail

  await assert.rejects(writeRecord(folder, baseRecord));
  assert.deepEqual(await readdir(folder), [RECORD_FILE]);
});

function errorWithCode(code) {
  const error = new Error(`simulated error ${code}`);
  error.code = code;
  return error;
}

function createFakeFs(changes = {}) {
  return {
    mkdir: async () => {},
    open: async () => ({
      writeFile: async () => {},
      sync: async () => {},
      close: async () => {},
    }),
    rename: async () => {},
    rm: async () => {},
    esperar: async () => {},
    ...changes,
  };
}

test("runs writeFile, fsync and close on the temporary file before the rename", async () => {
  const events = [];
  const destination = await writeRecord(
    "exec-fsync",
    baseRecord,
    createFakeFs({
      mkdir: async () => { events.push("mkdir"); },
      open: async () => {
        events.push("open");
        return {
          writeFile: async () => { events.push("writeFile"); },
          sync: async () => { events.push("sync"); },
          close: async () => { events.push("close"); },
        };
      },
      rename: async () => { events.push("rename"); },
      rm: async () => { events.push("rm"); },
    }),
  );

  assert.equal(destination, path.join("exec-fsync", RECORD_FILE));
  assert.deepEqual(events, ["mkdir", "open", "writeFile", "sync", "close", "rename"]);
});

test("retries rename on EPERM, EBUSY and EACCES with a short wait until it succeeds", async () => {
  const failures = [errorWithCode("EPERM"), errorWithCode("EBUSY"), errorWithCode("EACCES")];
  const waits = [];
  const removed = [];
  let renameCalls = 0;

  const destination = await writeRecord(
    "exec-retentativa",
    baseRecord,
    createFakeFs({
      rename: async () => {
        const error = failures[renameCalls];
        renameCalls++;
        if (error) throw error;
      },
      esperar: async (ms) => { waits.push(ms); },
      rm: async (filePath) => { removed.push(filePath); },
    }),
  );

  assert.equal(destination, path.join("exec-retentativa", RECORD_FILE));
  assert.equal(renameCalls, 4);
  assert.equal(waits.length, 3);
  assert.ok(waits.every((ms) => ms > 0));
  assert.deepEqual(removed, []);
});

test("gives up after 5 rename attempts on EPERM and removes the temporary file", async () => {
  const originalError = errorWithCode("EPERM");
  const waits = [];
  const removed = [];
  let renameCalls = 0;

  await assert.rejects(
    writeRecord(
      "exec-eperm-esgotado",
      baseRecord,
      createFakeFs({
        rename: async () => {
          renameCalls++;
          throw originalError;
        },
        esperar: async (ms) => { waits.push(ms); },
        rm: async (filePath, options) => { removed.push({ caminho: filePath, opcoes: options }); },
      }),
    ),
    (error) => error === originalError,
  );

  assert.equal(renameCalls, 5);
  assert.equal(waits.length, 4);
  assert.equal(removed.length, 1);
  assert.deepEqual(removed[0].opcoes, { force: true });
});

test("does not retry rename on a non-transient error and removes the temporary file", async () => {
  const originalError = errorWithCode("EXDEV");
  const waits = [];
  const removed = [];
  let renameCalls = 0;

  await assert.rejects(
    writeRecord(
      "exec-exdev",
      baseRecord,
      createFakeFs({
        rename: async () => {
          renameCalls++;
          throw originalError;
        },
        esperar: async (ms) => { waits.push(ms); },
        rm: async (filePath) => { removed.push(filePath); },
      }),
    ),
    (error) => error === originalError,
  );

  assert.equal(renameCalls, 1);
  assert.deepEqual(waits, []);
  assert.equal(removed.length, 1);
});

test("a failure of rm on the temporary file does not hide the original error of the rename or of the fsync", async () => {
  const renameError = errorWithCode("EIO");
  await assert.rejects(
    writeRecord(
      "exec-rm-falha-rename",
      baseRecord,
      createFakeFs({
        rename: async () => { throw renameError; },
        rm: async () => { throw new Error("falha no rm"); },
      }),
    ),
    (error) => error === renameError,
  );

  const syncError = errorWithCode("EIO");
  await assert.rejects(
    writeRecord(
      "exec-rm-falha-sync",
      baseRecord,
      createFakeFs({
        open: async () => ({
          writeFile: async () => {},
          sync: async () => { throw syncError; },
          close: async () => { throw new Error("falha no close"); },
        }),
        rm: async () => { throw new Error("falha no rm"); },
      }),
    ),
    (error) => error === syncError,
  );
});

test("refuses an empty folder or a record that is not an object", async () => {
  await assert.rejects(writeRecord("", baseRecord), ExecutionError);
  await assert.rejects(writeRecord("   ", baseRecord), ExecutionError);
  await assert.rejects(writeRecord(null, baseRecord), ExecutionError);
  await assert.rejects(writeRecord(path.join(root, "invalido"), null), ExecutionError);
  await assert.rejects(writeRecord(path.join(root, "invalido"), []), ExecutionError);
});
