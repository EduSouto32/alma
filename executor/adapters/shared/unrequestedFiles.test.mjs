import assert from "node:assert/strict";
import { test } from "node:test";
import { unrequestedFiles } from "./unrequestedFiles.mjs";

const z = (...fields) => fields.map((field) => `${field}\0`).join("");

test("without change between before and after, nothing", () => {
  assert.deepEqual(unrequestedFiles(z(" M a.js", "?? b.js"), z(" M a.js", "?? b.js")), []);
  assert.deepEqual(unrequestedFiles("", ""), []);
});

test("a new file, one changed later, or one that left the status shows up", () => {
  assert.deepEqual(unrequestedFiles("", z("?? new.js", " M old.js")), ["new.js", "old.js"]);
  assert.deepEqual(unrequestedFiles(z(" M a.js"), ""), ["a.js"]);
});

test("what was already changed before does not count", () => {
  assert.deepEqual(unrequestedFiles(z(" M a.js"), z(" M a.js", "?? b.js")), ["b.js"]);
});

test("a rename counts both sides, and the changed status of the same file shows up once", () => {
  assert.deepEqual(unrequestedFiles("", z("R  new.js", "old.js")), ["new.js", "old.js"]);
  assert.deepEqual(unrequestedFiles(z(" M a.js"), z("MM a.js")), ["a.js"]);
});

test("accents and spaces in paths come through whole, without quotes or escapes", () => {
  assert.deepEqual(unrequestedFiles("", z("?? folder with space/ação.js")), ["folder with space/ação.js"]);
});
