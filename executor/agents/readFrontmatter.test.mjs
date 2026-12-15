import assert from "node:assert/strict";
import { test } from "node:test";
import { readFrontmatter } from "./readFrontmatter.mjs";

test("splits fields and body, and the value may contain colons", () => {
  const { campos, corpo, erros } = readFrontmatter("---\na: um\nb: x: y (z)\n---\nTexto\n");
  assert.deepEqual(erros, []);
  assert.deepEqual({ ...campos }, { a: "um", b: "x: y (z)" });
  assert.equal(corpo, "Texto\n");
});

test("accepts CRLF and BOM", () => {
  const { campos, corpo } = readFrontmatter("﻿---\r\na: um\r\n---\r\nTexto\r\n");
  assert.equal(campos.a, "um");
  assert.equal(corpo, "Texto\n");
});

test("keys such as constructor and __proto__ are common fields", () => {
  const { campos, erros } = readFrontmatter("---\nconstructor: a\n__proto__: b\n---\nx\n");
  assert.deepEqual(erros, []);
  assert.deepEqual(Object.keys(campos), ["constructor", "__proto__"]);
  assert.equal(campos.constructor, "a");
  assert.equal(Object.getPrototypeOf(campos), null);
});

test("no frontmatter becomes an error", () => {
  assert.match(readFrontmatter("só texto").erros[0], /start with a frontmatter/);
});

test("a line without a key and a repeated field become errors", () => {
  const { erros } = readFrontmatter("---\nsolta\na: 1\na: 2\n---\nx\n");
  assert.equal(erros.length, 2);
  assert.match(erros[0], /without `key: value`/);
  assert.match(erros[1], /`a` repeated/);
});
