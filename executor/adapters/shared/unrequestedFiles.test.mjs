import assert from "node:assert/strict";
import { test } from "node:test";
import { unrequestedFiles } from "./unrequestedFiles.mjs";

const z = (...campos) => campos.map((campo) => `${campo}\0`).join("");

test("sem mudança entre antes e depois, nada", () => {
  assert.deepEqual(unrequestedFiles(z(" M a.js", "?? b.js"), z(" M a.js", "?? b.js")), []);
  assert.deepEqual(unrequestedFiles("", ""), []);
});

test("arquivo novo, alterado depois ou que sumiu do status aparece", () => {
  assert.deepEqual(unrequestedFiles("", z("?? novo.js", " M velho.js")), ["novo.js", "velho.js"]);
  assert.deepEqual(unrequestedFiles(z(" M a.js"), ""), ["a.js"]);
});

test("o que já estava mudado antes não conta", () => {
  assert.deepEqual(unrequestedFiles(z(" M a.js"), z(" M a.js", "?? b.js")), ["b.js"]);
});

test("renomeado conta os dois lados e o status mudado do mesmo arquivo aparece uma vez", () => {
  assert.deepEqual(unrequestedFiles("", z("R  novo.js", "antigo.js")), ["novo.js", "antigo.js"]);
  assert.deepEqual(unrequestedFiles(z(" M a.js"), z("MM a.js")), ["a.js"]);
});

test("acentos e espaços nos caminhos vêm inteiros, sem aspas nem escape", () => {
  assert.deepEqual(unrequestedFiles("", z("?? pasta com espaço/ação.js")), ["pasta com espaço/ação.js"]);
});
