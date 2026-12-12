import assert from "node:assert/strict";
import { test } from "node:test";
import { arquivosSemPedido } from "./arquivosSemPedido.mjs";

const z = (...campos) => campos.map((campo) => `${campo}\0`).join("");

test("sem mudança entre antes e depois, nada", () => {
  assert.deepEqual(arquivosSemPedido(z(" M a.js", "?? b.js"), z(" M a.js", "?? b.js")), []);
  assert.deepEqual(arquivosSemPedido("", ""), []);
});

test("arquivo novo, alterado depois ou que sumiu do status aparece", () => {
  assert.deepEqual(arquivosSemPedido("", z("?? novo.js", " M velho.js")), ["novo.js", "velho.js"]);
  assert.deepEqual(arquivosSemPedido(z(" M a.js"), ""), ["a.js"]);
});

test("o que já estava mudado antes não conta", () => {
  assert.deepEqual(arquivosSemPedido(z(" M a.js"), z(" M a.js", "?? b.js")), ["b.js"]);
});

test("renomeado conta os dois lados e o status mudado do mesmo arquivo aparece uma vez", () => {
  assert.deepEqual(arquivosSemPedido("", z("R  novo.js", "antigo.js")), ["novo.js", "antigo.js"]);
  assert.deepEqual(arquivosSemPedido(z(" M a.js"), z("MM a.js")), ["a.js"]);
});

test("acentos e espaços nos caminhos vêm inteiros, sem aspas nem escape", () => {
  assert.deepEqual(arquivosSemPedido("", z("?? pasta com espaço/ação.js")), ["pasta com espaço/ação.js"]);
});
