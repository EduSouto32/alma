import assert from "node:assert/strict";
import { test } from "node:test";
import { textoDeAgente } from "./agenteParaTeste.mjs";
import { lerAgente } from "./lerAgente.mjs";

test("lê e valida usando o nome do arquivo", async () => {
  const resultado = await lerAgente("agentes/exemplo.md", async () => textoDeAgente());
  assert.equal(resultado.valido, true);
});

test("arquivo que não existe vira erro com o caminho", async () => {
  const resultado = await lerAgente("nao/existe.md");
  assert.equal(resultado.valido, false);
  assert.match(resultado.erros[0], /nao\/existe\.md: não deu para ler \(ENOENT\)/);
});

test("os erros de validação levam o caminho", async () => {
  const resultado = await lerAgente("agentes/outro.md", async () => textoDeAgente());
  assert.match(resultado.erros[0], /^agentes\/outro\.md: nome `exemplo` diferente/);
});
