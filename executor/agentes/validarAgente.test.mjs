import assert from "node:assert/strict";
import { test } from "node:test";
import { textoDeAgente } from "./agenteParaTeste.mjs";
import { validarAgente } from "./validarAgente.mjs";

test("agente correto devolve o agente com as ferramentas em lista", () => {
  const { valido, agente } = validarAgente(textoDeAgente(), "exemplo");
  assert.equal(valido, true);
  assert.deepEqual(agente.ferramentas, ["ler", "buscar"]);
  assert.equal(agente.porte, "leve");
});

test("campo faltando é recusado, inclusive vazio", () => {
  const { erros } = validarAgente(textoDeAgente({ descricao: undefined, porte: "" }), "exemplo");
  assert.ok(erros.includes("campo faltando: `descricao`"));
  assert.ok(erros.includes("campo faltando: `porte`"));
});

test("campo desconhecido é recusado", () => {
  const { erros } = validarAgente(textoDeAgente({ model: "haiku" }), "exemplo");
  assert.deepEqual(erros, ["campo desconhecido: `model`"]);
});

test("capacidade inválida e repetida são recusadas", () => {
  assert.match(validarAgente(textoDeAgente({ ferramentas: "ler, voar" }), "exemplo").erros[0], /capacidade inválida: `voar`/);
  assert.match(validarAgente(textoDeAgente({ ferramentas: "ler, ler" }), "exemplo").erros[0], /repetida/);
});

test("porte inválido é recusado", () => {
  assert.match(validarAgente(textoDeAgente({ porte: "grande" }), "exemplo").erros[0], /porte inválido: `grande`/);
});

test("nome diferente do arquivo é recusado", () => {
  assert.match(validarAgente(textoDeAgente(), "outro").erros[0], /diferente do arquivo `outro`/);
});

test("corpo vazio é recusado", () => {
  assert.match(validarAgente(textoDeAgente({}, "\n  \n"), "exemplo").erros[0], /corpo/);
});

test("devolve todos os erros de uma vez e nenhum agente", () => {
  const { valido, erros, agente } = validarAgente(textoDeAgente({ ferramentas: "voar", porte: "x", extra: "1", nome: "z" }), "exemplo");
  assert.equal(valido, false);
  assert.equal(agente, null);
  assert.equal(erros.length, 4);
});
