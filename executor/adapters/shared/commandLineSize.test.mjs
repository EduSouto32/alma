import assert from "node:assert/strict";
import { test } from "node:test";
import { commandLineSize } from "./commandLineSize.mjs";

const size = (...args) => commandLineSize(args);

test("a simple argument counts its own size plus the space; empty becomes two quote characters", () => {
  assert.equal(size("abc"), 4);
  assert.equal(size(""), 3);
  assert.equal(size(), 0);
});

test("an argument with a space or tab goes between quotes", () => {
  assert.equal(size("a b"), 1 + 5);
  assert.equal(size("a\tb"), 1 + 5);
});

test("each quote becomes \\\" and the argument is wrapped", () => {
  assert.equal(size('"'), 1 + 4); // "\""
  assert.equal(size('a"b'), 1 + 6); // "a\"b"
});

test("backslashes before quotes double, and the trailing ones too; the others stay", () => {
  assert.equal(size('a\\"'), 1 + 7); // "a\\\""
  assert.equal(size("a b\\"), 1 + 7); // "a b\\"
  assert.equal(size("a b\\c"), 1 + 7); // "a b\c"
});
