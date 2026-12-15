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
  plan: planForTest(),
  base: "main",
  start: "2026-01-05T03:04:09Z",
});

test("reads exactly the record written (including after it is replaced)", async () => {
  const folder = path.join(root, "round-trip");
  await writeRecord(folder, baseRecord);
  assert.deepEqual(await readRecord(folder), baseRecord);

  const updated = updatePartState(baseRecord, {
    part: "a",
    state: "running",
    instant: "2026-01-05T03:05:00Z",
    log: "logs/a.log",
  });
  await writeRecord(folder, updated);
  assert.deepEqual(await readRecord(folder), updated);
});

test("accepts execution.json written with a UTF-8 BOM", async () => {
  const folder = path.join(root, "with-bom");
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, RECORD_FILE), `﻿${JSON.stringify(baseRecord)}`, "utf8");
  assert.deepEqual(await readRecord(folder), baseRecord);
});

test("a folder without execution.json throws ExecutionError with the path and ENOENT", async () => {
  const folder = path.join(root, "missing");
  await assert.rejects(
    readRecord(folder),
    (error) => error instanceof ExecutionError && error.message.includes(RECORD_FILE) && error.message.includes("ENOENT"),
  );
});

test("broken JSON throws ExecutionError with the path", async () => {
  const folder = path.join(root, "broken");
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, RECORD_FILE), "{ id: ", "utf8");
  await assert.rejects(
    readRecord(folder),
    (error) => error instanceof ExecutionError && error.message.includes(RECORD_FILE) && /invalid JSON/.test(error.message),
  );
});

test("valid JSON outside the record shape throws ExecutionError with the path", async () => {
  for (const [name, content] of [
    ["null", "null"],
    ["list", "[]"],
    ["empty", "{}"],
    ["id-empty", JSON.stringify({ id: "   ", parts: [] })],
  ]) {
    const folder = path.join(root, `shape-${name}`);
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
    ["part-null", [null], /parts\[0\] invalid/],
    ["id-empty", [{ id: "", role: "rule", state: "pending" }], /parts\[0\]\.id invalid/],
    ["id-spaces", [{ id: "   ", role: "rule", state: "pending" }], /parts\[0\]\.id invalid/],
    ["id-number", [{ id: 123, role: "rule", state: "pending" }], /parts\[0\]\.id invalid/],
    [
      "id-repeated",
      [
        { id: "a", role: "rule", state: "pending" },
        { id: "a", role: "front", state: "pending" },
      ],
      /parts\[1\]\.id repeated/,
    ],
    ["role-empty", [{ id: "a", role: "", state: "pending" }], /parts\[0\]\.role invalid/],
    ["role-unknown", [{ id: "a", role: "unknown", state: "pending" }], /parts\[0\]\.role invalid/],
    ["role-prototype", [{ id: "a", role: "toString", state: "pending" }], /parts\[0\]\.role invalid/],
    ["state-unknown", [{ id: "a", role: "rule", state: "unknown" }], /parts\[0\]\.state invalid/],
    ["state-prototype", [{ id: "a", role: "rule", state: "toString" }], /parts\[0\]\.state invalid/],
    ["state-null", [{ id: "a", role: "rule", state: null }], /parts\[0\]\.state invalid/],
  ];

  for (const [name, parts, pattern] of cases) {
    const folder = path.join(root, `part-${name}`);
    await mkdir(folder, { recursive: true });
    await writeFile(
      path.join(folder, RECORD_FILE),
      JSON.stringify({ ...baseRecord, parts }),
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
