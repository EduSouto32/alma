import assert from "node:assert/strict";
import { test } from "node:test";
import { lerStatus } from "./lerStatus.mjs";

test("separa modificados, não rastreados e ignorados", () => {
  const texto = " M a.txt\n?? novo.txt\n!! node_modules/\n!! dist/x.js\n";
  assert.deepEqual(lerStatus(texto), {
    mudancas: [" M a.txt", "?? novo.txt"],
    ignorados: ["node_modules/", "dist/x.js"],
  });
});

test("saída vazia ou só de linhas em branco não tem nada", () => {
  assert.deepEqual(lerStatus(""), { mudancas: [], ignorados: [] });
  assert.deepEqual(lerStatus("\n \r\n"), { mudancas: [], ignorados: [] });
});

test("só ignorados: nenhuma mudança", () => {
  assert.deepEqual(lerStatus("!! a.log\r\n"), { mudancas: [], ignorados: ["a.log"] });
});
