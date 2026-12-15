import assert from "node:assert/strict";
import { test } from "node:test";
import { agentText } from "./agentForTest.mjs";
import { validateAgent } from "./validateAgent.mjs";

test("a correct agent returns the agent with the tools as a list", () => {
  const { valido, agente } = validateAgent(agentText(), "exemplo");
  assert.equal(valido, true);
  assert.deepEqual(agente.ferramentas, ["ler", "buscar"]);
  assert.equal(agente.porte, "leve");
});

test("a missing field is refused, including an empty one", () => {
  const { erros } = validateAgent(agentText({ descricao: undefined, porte: "" }), "exemplo");
  assert.ok(erros.includes("missing field: `descricao`"));
  assert.ok(erros.includes("missing field: `porte`"));
});

test("an unknown field is refused", () => {
  const { erros } = validateAgent(agentText({ model: "haiku" }), "exemplo");
  assert.deepEqual(erros, ["unknown field: `model`"]);
});

test("an invalid or repeated capability is refused", () => {
  assert.match(validateAgent(agentText({ ferramentas: "ler, voar" }), "exemplo").erros[0], /invalid capability: `voar`/);
  assert.match(validateAgent(agentText({ ferramentas: "ler, ler" }), "exemplo").erros[0], /repeated/);
});

test("an invalid size is refused", () => {
  assert.match(validateAgent(agentText({ porte: "grande" }), "exemplo").erros[0], /invalid size: `grande`/);
});

test("a name different from the file is refused", () => {
  assert.match(validateAgent(agentText(), "outro").erros[0], /differs from the file `outro`/);
});

test("an empty body is refused", () => {
  assert.match(validateAgent(agentText({}, "\n  \n"), "exemplo").erros[0], /body/);
});

test("returns all errors at once and no agent", () => {
  const { valido, erros, agente } = validateAgent(agentText({ ferramentas: "voar", porte: "x", extra: "1", nome: "z" }), "exemplo");
  assert.equal(valido, false);
  assert.equal(agente, null);
  assert.equal(erros.length, 4);
});
