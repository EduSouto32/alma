import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { AdapterRecordInsideFolderError } from "./adapterErrors.mjs";
import { validateRecordOutsideFolder } from "./validateRecordOutsideFolder.mjs";

const pasta = path.resolve("raiz", "parte");

test("aceita registro fora da pasta, inclusive numa pasta irmã de nome parecido", () => {
  validateRecordOutsideFolder(path.resolve("raiz", "registros", "a.log"), pasta, "agy");
  validateRecordOutsideFolder(path.resolve("raiz", "parte-outra", "a.log"), pasta, "agy");
  validateRecordOutsideFolder(path.resolve("raiz", "a.log"), pasta, "agy");
});

test("recusa registro dentro da pasta, em qualquer profundidade ou com ..", () => {
  for (const registro of [path.join(pasta, "a.log"), path.join(pasta, "x", "y", "a.log"), path.join(pasta, "x", "..", "a.log")]) {
    assert.throws(() => validateRecordOutsideFolder(registro, pasta, "claude"), AdapterRecordInsideFolderError);
  }
});

test("recusa o registro que é a própria pasta", () => {
  assert.throws(() => validateRecordOutsideFolder(pasta, pasta, "agy"), AdapterRecordInsideFolderError);
});

test("o erro leva o nome do CLI no texto", () => {
  assert.throws(() => validateRecordOutsideFolder(path.join(pasta, "a.log"), pasta, "claude"), (e) => e.cli === "claude" && /^o registro/.test(e.message));
});
