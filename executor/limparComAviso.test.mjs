import assert from "node:assert/strict";
import { test } from "node:test";
import { limparComAviso } from "./limparComAviso.mjs";

test("limpeza que dá certo não avisa nada", async () => {
  const avisos = [];
  await limparComAviso(async () => {}, (linha) => avisos.push(linha));
  assert.deepEqual(avisos, []);
});

test("limpeza que falha só avisa, com a causa, e não lança", async () => {
  const avisos = [];
  await limparComAviso(async () => { throw new Error("EBUSY"); }, (linha) => avisos.push(linha));
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /^Aviso:.*EBUSY/);
});
