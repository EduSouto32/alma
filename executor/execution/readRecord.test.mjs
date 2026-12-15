import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { planForTest } from "../plan/planForTest.mjs";
import { ExecutionError } from "./executionError.mjs";
import { writeRecord } from "./writeRecord.mjs";
import { readRecord } from "./readRecord.mjs";
import { RECORD_FILE, updatePartState, createExecutionRecord } from "./executionRecord.mjs";

let root;
before(async () => {
  root = await mkdtemp(path.join(tmpdir(), "soul-agents-read-record-"));
});
after(() => rm(root, { recursive: true, force: true, maxRetries: 3 }));

const baseRecord = createExecutionRecord({
  id: "20260105-030409-a1b2",
  plano: planForTest(),
  base: "main",
  inicio: "2026-01-05T03:04:09Z",
});

test("reads exactly the record written (including after it is replaced)", async () => {
  const folder = path.join(root, "round-trip");
  await writeRecord(folder, baseRecord);
  assert.deepEqual(await readRecord(folder), baseRecord);

  const updated = updatePartState(baseRecord, {
    parte: "a",
    estado: "rodando",
    instante: "2026-01-05T03:05:00Z",
    log: "logs/a.log",
  });
  await writeRecord(folder, updated);
  assert.deepEqual(await readRecord(folder), updated);
});

test("accepts execucao.json written with a UTF-8 BOM", async () => {
  const folder = path.join(root, "com-bom");
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, RECORD_FILE), `﻿${JSON.stringify(baseRecord)}`, "utf8");
  assert.deepEqual(await readRecord(folder), baseRecord);
});

test("a folder without execucao.json throws ExecutionError with the path and ENOENT", async () => {
  const folder = path.join(root, "ausente");
  await assert.rejects(
    readRecord(folder),
    (error) => error instanceof ExecutionError && error.message.includes(RECORD_FILE) && error.message.includes("ENOENT"),
  );
});

test("broken JSON throws ExecutionError with the path", async () => {
  const folder = path.join(root, "quebrado");
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, RECORD_FILE), "{ id: ", "utf8");
  await assert.rejects(
    readRecord(folder),
    (error) => error instanceof ExecutionError && error.message.includes(RECORD_FILE) && /invalid JSON/.test(error.message),
  );
});

test("valid JSON outside the record shape throws ExecutionError with the path", async () => {
  for (const [name, content] of [
    ["nulo", "null"],
    ["lista", "[]"],
    ["vazio", "{}"],
    ["id-vazio", JSON.stringify({ id: "   ", partes: [] })],
  ]) {
    const folder = path.join(root, `forma-${name}`);
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, RECORD_FILE), content, "utf8");
    await assert.rejects(
      readRecord(folder),
      (error) => error instanceof ExecutionError && error.message.includes(RECORD_FILE) && /invalid/.test(error.message),
    );
  }
});

test("refuses invalid parts (not an object, id, role or unknown state) citing the path", async () => {
  const cases = [
    ["parte-nula", [null], /partes\[0\] invalid/],
    ["id-vazio", [{ id: "", papel: "regra", estado: "pendente" }], /partes\[0\]\.id invalid/],
    ["id-espacos", [{ id: "   ", papel: "regra", estado: "pendente" }], /partes\[0\]\.id invalid/],
    ["id-numero", [{ id: 123, papel: "regra", estado: "pendente" }], /partes\[0\]\.id invalid/],
    [
      "id-repetido",
      [
        { id: "a", papel: "regra", estado: "pendente" },
        { id: "a", papel: "front", estado: "pendente" },
      ],
      /partes\[1\]\.id repeated/,
    ],
    ["papel-vazio", [{ id: "a", papel: "", estado: "pendente" }], /partes\[0\]\.papel invalid/],
    ["papel-desconhecido", [{ id: "a", papel: "desconhecido", estado: "pendente" }], /partes\[0\]\.papel invalid/],
    ["papel-prototype", [{ id: "a", papel: "toString", estado: "pendente" }], /partes\[0\]\.papel invalid/],
    ["estado-desconhecido", [{ id: "a", papel: "regra", estado: "desconhecido" }], /partes\[0\]\.estado invalid/],
    ["estado-prototype", [{ id: "a", papel: "regra", estado: "toString" }], /partes\[0\]\.estado invalid/],
    ["estado-nulo", [{ id: "a", papel: "regra", estado: null }], /partes\[0\]\.estado invalid/],
  ];

  for (const [name, partes, pattern] of cases) {
    const folder = path.join(root, `parte-${name}`);
    await mkdir(folder, { recursive: true });
    await writeFile(
      path.join(folder, RECORD_FILE),
      JSON.stringify({ ...baseRecord, partes }),
      "utf8",
    );
    await assert.rejects(
      readRecord(folder),
      (error) => error instanceof ExecutionError && error.message.includes(RECORD_FILE) && pattern.test(error.message),
      `expected an error in ${name}`,
    );
  }
});

test("refuses an empty folder or one that is not text", async () => {
  await assert.rejects(readRecord(""), ExecutionError);
  await assert.rejects(readRecord("   "), ExecutionError);
  await assert.rejects(readRecord(null), ExecutionError);
});
