import assert from "node:assert/strict";
import { test } from "node:test";
import { readDiffChanges } from "./readDiffChanges.mjs";

test("empty output has no changes", () => {
  assert.deepEqual(readDiffChanges(""), []);
});

test("reads path and modes for add, modify and remove", () => {
  const output = ":000000 100644 0000 abcd A\0novo.txt\0:100644 100755 aaaa bbbb M\0pasta com espaço/ação.sh\0:100644 000000 cccc 0000 D\0velho.txt\0";
  assert.deepEqual(readDiffChanges(output), [
    { caminho: "novo.txt", modoAntigo: "000000", modoNovo: "100644" },
    { caminho: "pasta com espaço/ação.sh", modoAntigo: "100644", modoNovo: "100755" },
    { caminho: "velho.txt", modoAntigo: "100644", modoNovo: "000000" },
  ]);
});
