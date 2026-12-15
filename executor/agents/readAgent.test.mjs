import assert from "node:assert/strict";
import { test } from "node:test";
import { agentText } from "./agentForTest.mjs";
import { readAgent } from "./readAgent.mjs";

test("lê e valida usando o nome do arquivo", async () => {
  const resultado = await readAgent("agents/exemplo.md", async () => agentText());
  assert.equal(resultado.valido, true);
});

test("arquivo que não existe vira erro com o caminho", async () => {
  const resultado = await readAgent("nao/existe.md");
  assert.equal(resultado.valido, false);
  assert.match(resultado.erros[0], /nao\/existe\.md: não deu para ler \(ENOENT\)/);
});

test("os erros de validação levam o caminho", async () => {
  const resultado = await readAgent("agents/outro.md", async () => agentText());
  assert.match(resultado.erros[0], /^agents\/outro\.md: nome `exemplo` diferente/);
});
