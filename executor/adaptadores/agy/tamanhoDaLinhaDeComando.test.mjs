import assert from "node:assert/strict";
import { test } from "node:test";
import { tamanhoDaLinhaDeComando } from "./tamanhoDaLinhaDeComando.mjs";

const tamanho = (...argumentos) => tamanhoDaLinhaDeComando(argumentos);

test("argumento simples conta o próprio tamanho mais o espaço; vazio vira dois caracteres de aspas", () => {
  assert.equal(tamanho("abc"), 4);
  assert.equal(tamanho(""), 3);
  assert.equal(tamanho(), 0);
});

test("argumento com espaço ou tab vai entre aspas", () => {
  assert.equal(tamanho("a b"), 1 + 5);
  assert.equal(tamanho("a\tb"), 1 + 5);
});

test("cada aspa vira \\\" e o argumento é cercado", () => {
  assert.equal(tamanho('"'), 1 + 4); // "\""
  assert.equal(tamanho('a"b'), 1 + 6); // "a\"b"
});

test("barras antes de aspas dobram, e as do fim também; as outras ficam", () => {
  assert.equal(tamanho('a\\"'), 1 + 7); // "a\\\""
  assert.equal(tamanho("a b\\"), 1 + 7); // "a b\\"
  assert.equal(tamanho("a b\\c"), 1 + 7); // "a b\c"
});
