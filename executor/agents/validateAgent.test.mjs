import assert from "node:assert/strict";
import { test } from "node:test";
import { agentText } from "./agentForTest.mjs";
import { validateAgent } from "./validateAgent.mjs";

test("agente correto devolve o agente com as ferramentas em lista", () => {
  const { valido, agente } = validateAgent(agentText(), "exemplo");
  assert.equal(valido, true);
  assert.deepEqual(agente.ferramentas, ["ler", "buscar"]);
  assert.equal(agente.porte, "leve");
});

test("campo faltando é recusado, inclusive vazio", () => {
  const { erros } = validateAgent(agentText({ descricao: undefined, porte: "" }), "exemplo");
  assert.ok(erros.includes("campo faltando: `descricao`"));
  assert.ok(erros.includes("campo faltando: `porte`"));
});

test("campo desconhecido é recusado", () => {
  const { erros } = validateAgent(agentText({ model: "haiku" }), "exemplo");
  assert.deepEqual(erros, ["campo desconhecido: `model`"]);
});

test("capacidade inválida e repetida são recusadas", () => {
  assert.match(validateAgent(agentText({ ferramentas: "ler, voar" }), "exemplo").erros[0], /capacidade inválida: `voar`/);
  assert.match(validateAgent(agentText({ ferramentas: "ler, ler" }), "exemplo").erros[0], /repetida/);
});

test("porte inválido é recusado", () => {
  assert.match(validateAgent(agentText({ porte: "grande" }), "exemplo").erros[0], /porte inválido: `grande`/);
});

test("nome diferente do arquivo é recusado", () => {
  assert.match(validateAgent(agentText(), "outro").erros[0], /diferente do arquivo `outro`/);
});

test("corpo vazio é recusado", () => {
  assert.match(validateAgent(agentText({}, "\n  \n"), "exemplo").erros[0], /corpo/);
});

test("devolve todos os erros de uma vez e nenhum agente", () => {
  const { valido, erros, agente } = validateAgent(agentText({ ferramentas: "voar", porte: "x", extra: "1", nome: "z" }), "exemplo");
  assert.equal(valido, false);
  assert.equal(agente, null);
  assert.equal(erros.length, 4);
});
