import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { acquireLock } from "./memoryLock.mjs";

const root = mkdtempSync(join(tmpdir(), "soul-agents-lock-"));
after(() => rmSync(root, { recursive: true, force: true }));

test("whoever takes the lock blocks the others; once released, it can be taken again", () => {
  const path = join(root, "t1");
  const lock = acquireLock(path, new Date());
  assert.ok(lock);
  assert.equal(acquireLock(path, new Date()), null);
  lock.release();
  assert.equal(existsSync(path), false);
  assert.ok(acquireLock(path, new Date()));
});

test("an orphaned lock (older than the validity) is taken over; a recent one is not", () => {
  const path = join(root, "t2");
  acquireLock(path, new Date());
  const now = new Date("2026-01-01T12:00:00Z");
  const aMinuteAgo = new Date(now.getTime() - 60_000);
  utimesSync(path, aMinuteAgo, aMinuteAgo);
  assert.equal(acquireLock(path, now), null);
  const threeMinutesAgo = new Date(now.getTime() - 3 * 60_000);
  utimesSync(path, threeMinutesAgo, threeMinutesAgo);
  assert.ok(acquireLock(path, now));
});
