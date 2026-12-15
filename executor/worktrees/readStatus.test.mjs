import assert from "node:assert/strict";
import { test } from "node:test";
import { readStatus } from "./readStatus.mjs";

test("separa modificados, não rastreados e ignorados", () => {
  const texto = " M a.txt\n?? novo.txt\n!! node_modules/\n!! dist/x.js\n";
  assert.deepEqual(readStatus(texto), {
    mudancas: [" M a.txt", "?? novo.txt"],
    ignorados: ["node_modules/", "dist/x.js"],
  });
});

test("saída vazia ou só de linhas em branco não tem nada", () => {
  assert.deepEqual(readStatus(""), { mudancas: [], ignorados: [] });
  assert.deepEqual(readStatus("\n \r\n"), { mudancas: [], ignorados: [] });
});

test("só ignorados: nenhuma mudança", () => {
  assert.deepEqual(readStatus("!! a.log\r\n"), { mudancas: [], ignorados: ["a.log"] });
});
