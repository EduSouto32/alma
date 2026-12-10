import assert from "node:assert/strict";
import { test } from "node:test";
import { AlvoForaDoProjeto, alvoDoTeste } from "./alvoDoTeste.mjs";

test("sem alvo, ou com ponto, é a raiz", () => {
  assert.equal(alvoDoTeste(), ".");
  assert.equal(alvoDoTeste("."), ".");
  assert.equal(alvoDoTeste("./"), ".");
});

test("normaliza barras, ./ e a barra do fim", () => {
  assert.equal(alvoDoTeste("./frontend/"), "frontend");
  assert.equal(alvoDoTeste("backend\\src"), "backend/src");
});

test("subir de pasta é recusado", () => {
  assert.throws(() => alvoDoTeste("../outro"), AlvoForaDoProjeto);
  assert.throws(() => alvoDoTeste("a/../../b"), AlvoForaDoProjeto);
});

test("caminho absoluto é recusado, no Linux e no Windows", () => {
  assert.throws(() => alvoDoTeste("/etc"), AlvoForaDoProjeto);
  assert.throws(() => alvoDoTeste("C:\\Users"), AlvoForaDoProjeto);
  assert.throws(() => alvoDoTeste("\\\\servidor\\pasta"), AlvoForaDoProjeto);
});
