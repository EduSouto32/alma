import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { comImportacao, importacaoDe, jaImportaOPadrao } from "./importacao.mjs";

const CASA = join("C:", "Users", "Ana");

test("a alma na pasta do usuário é importada pelo atalho ~", () => {
  assert.equal(importacaoDe(join(CASA, "alma", "CLAUDE.md"), CASA), "@~/alma/CLAUDE.md");
});

test("a alma fora da pasta do usuário é importada pelo caminho inteiro, com barra normal", () => {
  assert.equal(importacaoDe(join("D:", "repos", "alma", "CLAUDE.md"), CASA), "@D:/repos/alma/CLAUDE.md");
});

test("um CLAUDE.md que não existe recebe só a importação", () => {
  assert.deepEqual(comImportacao(null, "@~/alma/CLAUDE.md"), { texto: "@~/alma/CLAUDE.md\n", mudou: true });
});

test("a importação antiga, de antes da alma, é trocada sem mexer no resto", () => {
  const { texto, mudou } = comImportacao("@~/.claude/CLAUDE.md\n\nSó desta conta: responda curto.\n", "@~/alma/CLAUDE.md");
  assert.equal(mudou, true);
  assert.equal(texto, "@~/alma/CLAUDE.md\n\nSó desta conta: responda curto.\n");
});

test("um CLAUDE.md escrito à mão ganha a importação no topo e fica inteiro", () => {
  const { texto } = comImportacao("# Minhas regras\n", "@~/alma/CLAUDE.md");
  assert.equal(texto, "@~/alma/CLAUDE.md\n\n# Minhas regras\n");
});

test("não muda nada quando a importação já está lá, mesmo com CRLF", () => {
  assert.equal(comImportacao("@~/alma/CLAUDE.md\r\n", "@~/alma/CLAUDE.md").mudou, false);
});

test("reconhece um CLAUDE.md que já importa o padrão, pela importação atual ou por uma antiga", () => {
  assert.equal(jaImportaOPadrao("@~/alma/CLAUDE.md\n\nSó desta conta.\n", "@~/alma/CLAUDE.md"), true);
  assert.equal(jaImportaOPadrao("@~/.claude/CLAUDE.md\n", "@D:/repos/alma/CLAUDE.md"), true);
});

test("um CLAUDE.md sem importação do padrão (o de antes da alma) não é reconhecido", () => {
  assert.equal(jaImportaOPadrao("# CLAUDE.md\n\n## Quem eu sou\n", "@~/alma/CLAUDE.md"), false);
  assert.equal(jaImportaOPadrao("", "@~/alma/CLAUDE.md"), false);
});
