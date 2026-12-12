import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { estaDentro, mesmaPasta } from "./compararPastas.mjs";

const pai = path.resolve("/projetos/repo");

test("mesmaPasta: igual, com barra no fim e com segmentos ./ e ../", () => {
  assert.equal(mesmaPasta(pai, pai), true);
  assert.equal(mesmaPasta(pai + path.sep, pai), true);
  assert.equal(mesmaPasta(path.join(pai, "x", ".."), pai), true);
});

test("mesmaPasta: pastas diferentes, mesmo com nome parecido, não são a mesma", () => {
  assert.equal(mesmaPasta(pai, path.join(pai, "x")), false);
  assert.equal(mesmaPasta(pai, `${pai}2`), false);
});

test("mesmaPasta: diferença de caixa só vale no Windows", () => {
  assert.equal(mesmaPasta(pai, pai.toUpperCase()), process.platform === "win32");
});

test("estaDentro: a própria pasta e as filhas estão dentro", () => {
  assert.equal(estaDentro(pai, pai), true);
  assert.equal(estaDentro(pai, path.join(pai, "a", "b")), true);
});

test("estaDentro: a pasta mãe, a irmã de nome parecido e outro lugar não estão", () => {
  assert.equal(estaDentro(pai, path.dirname(pai)), false);
  assert.equal(estaDentro(pai, `${pai}-outro`), false);
  assert.equal(estaDentro(pai, path.join(path.dirname(pai), "outro")), false);
});

test("estaDentro: nome que começa com .. não é confundido com sair da pasta", () => {
  assert.equal(estaDentro(pai, path.join(pai, "..oculta")), true);
});

test("estaDentro no Windows: outro drive não está dentro", { skip: process.platform !== "win32" }, () => {
  assert.equal(estaDentro("C:\\projetos", "D:\\projetos\\x"), false);
});
