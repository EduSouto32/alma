import assert from "node:assert/strict";
import { test } from "node:test";
import { readFrontmatter } from "./readFrontmatter.mjs";

test("splits fields and body, and the value may contain colons", () => {
  const { fields, body, errors } = readFrontmatter("---\na: um\nb: x: y (z)\n---\nText\n");
  assert.deepEqual(errors, []);
  assert.deepEqual({ ...fields }, { a: "um", b: "x: y (z)" });
  assert.equal(body, "Text\n");
});

test("accepts CRLF and BOM", () => {
  const { fields, body } = readFrontmatter("﻿---\r\na: um\r\n---\r\nText\r\n");
  assert.equal(fields.a, "um");
  assert.equal(body, "Text\n");
});

test("keys such as constructor and __proto__ are common fields", () => {
  const { fields, errors } = readFrontmatter("---\nconstructor: a\n__proto__: b\n---\nx\n");
  assert.deepEqual(errors, []);
  assert.deepEqual(Object.keys(fields), ["constructor", "__proto__"]);
  assert.equal(fields.constructor, "a");
  assert.equal(Object.getPrototypeOf(fields), null);
});

test("no frontmatter becomes an error", () => {
  assert.match(readFrontmatter("just text").errors[0], /start with a frontmatter/);
});

test("a line without a key and a repeated field become errors", () => {
  const { errors } = readFrontmatter("---\nloose\na: 1\na: 2\n---\nx\n");
  assert.equal(errors.length, 2);
  assert.match(errors[0], /without `key: value`/);
  assert.match(errors[1], /`a` repeated/);
});
