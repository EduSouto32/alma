import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { isInside, sameFolder } from "./compareFolders.mjs";

const pai = path.resolve("/projetos/repo");

test("sameFolder: igual, com barra no fim e com segmentos ./ e ../", () => {
  assert.equal(sameFolder(pai, pai), true);
  assert.equal(sameFolder(pai + path.sep, pai), true);
  assert.equal(sameFolder(path.join(pai, "x", ".."), pai), true);
});

test("sameFolder: pastas diferentes, mesmo com nome parecido, não são a mesma", () => {
  assert.equal(sameFolder(pai, path.join(pai, "x")), false);
  assert.equal(sameFolder(pai, `${pai}2`), false);
});

test("sameFolder: diferença de caixa só vale no Windows", () => {
  assert.equal(sameFolder(pai, pai.toUpperCase()), process.platform === "win32");
});

test("isInside: a própria pasta e as filhas estão dentro", () => {
  assert.equal(isInside(pai, pai), true);
  assert.equal(isInside(pai, path.join(pai, "a", "b")), true);
});

test("isInside: a pasta mãe, a irmã de nome parecido e outro lugar não estão", () => {
  assert.equal(isInside(pai, path.dirname(pai)), false);
  assert.equal(isInside(pai, `${pai}-outro`), false);
  assert.equal(isInside(pai, path.join(path.dirname(pai), "outro")), false);
});

test("isInside: nome que começa com .. não é confundido com sair da pasta", () => {
  assert.equal(isInside(pai, path.join(pai, "..oculta")), true);
});

test("isInside no Windows: outro drive não está dentro", { skip: process.platform !== "win32" }, () => {
  assert.equal(isInside("C:\\projetos", "D:\\projetos\\x"), false);
});
