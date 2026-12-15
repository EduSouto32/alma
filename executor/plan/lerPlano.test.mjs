import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { lerPlano } from "./lerPlano.mjs";
import { planoParaTeste } from "./planoParaTeste.mjs";

const lendo = (texto) => async () => texto;

test("lê e valida o plano de exemplo do disco", async () => {
  const resultado = await lerPlano(fileURLToPath(new URL("./exemplo.json", import.meta.url)));
  assert.equal(resultado.valido, true);
  assert.equal(resultado.plano.partes.length, 3);
});

test("aceita JSON com BOM (o PowerShell 5 grava assim)", async () => {
  const resultado = await lerPlano("p.json", lendo("\uFEFF" + JSON.stringify(planoParaTeste())));
  assert.equal(resultado.valido, true);
});

test("arquivo que não existe vira erro com o caminho", async () => {
  const resultado = await lerPlano("nao/existe.json");
  assert.equal(resultado.valido, false);
  assert.equal(resultado.plano, null);
  assert.match(resultado.erros[0], /nao\/existe\.json: não deu para ler \(ENOENT\)/);
});

test("JSON quebrado vira erro com o caminho", async () => {
  const resultado = await lerPlano("p.json", lendo("{ formato: 1"));
  assert.equal(resultado.valido, false);
  assert.match(resultado.erros[0], /p\.json: JSON inválido/);
});

test("plano inválido não devolve o plano, só os erros", async () => {
  const resultado = await lerPlano("p.json", lendo(JSON.stringify(planoParaTeste([]))));
  assert.equal(resultado.plano, null);
  assert.match(resultado.erros[0], /ao menos uma parte/);
});
