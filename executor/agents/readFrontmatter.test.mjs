import assert from "node:assert/strict";
import { test } from "node:test";
import { readFrontmatter } from "./readFrontmatter.mjs";

test("separa campos e corpo, e o valor pode ter dois-pontos", () => {
  const { campos, corpo, erros } = readFrontmatter("---\na: um\nb: x: y (z)\n---\nTexto\n");
  assert.deepEqual(erros, []);
  assert.deepEqual({ ...campos }, { a: "um", b: "x: y (z)" });
  assert.equal(corpo, "Texto\n");
});

test("aceita CRLF e BOM", () => {
  const { campos, corpo } = readFrontmatter("﻿---\r\na: um\r\n---\r\nTexto\r\n");
  assert.equal(campos.a, "um");
  assert.equal(corpo, "Texto\n");
});

test("chaves como constructor e __proto__ são campos comuns", () => {
  const { campos, erros } = readFrontmatter("---\nconstructor: a\n__proto__: b\n---\nx\n");
  assert.deepEqual(erros, []);
  assert.deepEqual(Object.keys(campos), ["constructor", "__proto__"]);
  assert.equal(campos.constructor, "a");
  assert.equal(Object.getPrototypeOf(campos), null);
});

test("sem frontmatter vira erro", () => {
  assert.match(readFrontmatter("só texto").erros[0], /começar com um frontmatter/);
});

test("linha sem chave e campo repetido viram erros", () => {
  const { erros } = readFrontmatter("---\nsolta\na: 1\na: 2\n---\nx\n");
  assert.equal(erros.length, 2);
  assert.match(erros[0], /sem `chave: valor`/);
  assert.match(erros[1], /`a` repetido/);
});
