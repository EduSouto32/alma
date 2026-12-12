import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { ErroDeRegistroDentroDaPastaDoAdaptador } from "./errosDoAdaptador.mjs";
import { validarRegistroForaDaPasta } from "./validarRegistroForaDaPasta.mjs";

const pasta = path.resolve("raiz", "parte");

test("aceita registro fora da pasta, inclusive numa pasta irmã de nome parecido", () => {
  validarRegistroForaDaPasta(path.resolve("raiz", "registros", "a.log"), pasta, "agy");
  validarRegistroForaDaPasta(path.resolve("raiz", "parte-outra", "a.log"), pasta, "agy");
  validarRegistroForaDaPasta(path.resolve("raiz", "a.log"), pasta, "agy");
});

test("recusa registro dentro da pasta, em qualquer profundidade ou com ..", () => {
  for (const registro of [path.join(pasta, "a.log"), path.join(pasta, "x", "y", "a.log"), path.join(pasta, "x", "..", "a.log")]) {
    assert.throws(() => validarRegistroForaDaPasta(registro, pasta, "claude"), ErroDeRegistroDentroDaPastaDoAdaptador);
  }
});

test("recusa o registro que é a própria pasta", () => {
  assert.throws(() => validarRegistroForaDaPasta(pasta, pasta, "agy"), ErroDeRegistroDentroDaPastaDoAdaptador);
});

test("o erro leva o nome do CLI no texto", () => {
  assert.throws(() => validarRegistroForaDaPasta(path.join(pasta, "a.log"), pasta, "claude"), (e) => e.cli === "claude" && /^o registro/.test(e.message));
});
