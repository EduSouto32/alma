import assert from "node:assert/strict";
import { test } from "node:test";
import { lerMudancasDoDiff } from "./lerMudancasDoDiff.mjs";

test("saída vazia não tem mudanças", () => {
  assert.deepEqual(lerMudancasDoDiff(""), []);
});

test("lê caminho e modos de adição, modificação e remoção", () => {
  const saida = ":000000 100644 0000 abcd A\0novo.txt\0:100644 100755 aaaa bbbb M\0pasta com espaço/ação.sh\0:100644 000000 cccc 0000 D\0velho.txt\0";
  assert.deepEqual(lerMudancasDoDiff(saida), [
    { caminho: "novo.txt", modoAntigo: "000000", modoNovo: "100644" },
    { caminho: "pasta com espaço/ação.sh", modoAntigo: "100644", modoNovo: "100755" },
    { caminho: "velho.txt", modoAntigo: "100644", modoNovo: "000000" },
  ]);
});
