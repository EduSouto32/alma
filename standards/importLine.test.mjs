import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { withImportLine, importLineOf, alreadyImportsStandard } from "./importLine.mjs";

const CASA = join("C:", "Users", "Ana");

test("a soulAgents na pasta do usuário é importada pelo atalho ~", () => {
  assert.equal(importLineOf(join(CASA, "soul-agents", "CLAUDE.md"), CASA), "@~/soul-agents/CLAUDE.md");
});

test("a soulAgents fora da pasta do usuário é importada pelo caminho inteiro, com barra normal", () => {
  assert.equal(importLineOf(join("D:", "repos", "soul-agents", "CLAUDE.md"), CASA), "@D:/repos/soul-agents/CLAUDE.md");
});

test("um CLAUDE.md que não existe recebe só a importação", () => {
  assert.deepEqual(withImportLine(null, "@~/soul-agents/CLAUDE.md"), { texto: "@~/soul-agents/CLAUDE.md\n", mudou: true });
});

test("a importação antiga, de antes da soulAgents, é trocada sem mexer no resto", () => {
  const { texto, mudou } = withImportLine("@~/.claude/CLAUDE.md\n\nSó desta conta: responda curto.\n", "@~/soul-agents/CLAUDE.md");
  assert.equal(mudou, true);
  assert.equal(texto, "@~/soul-agents/CLAUDE.md\n\nSó desta conta: responda curto.\n");
});

test("um CLAUDE.md escrito à mão ganha a importação no topo e fica inteiro", () => {
  const { texto } = withImportLine("# Minhas regras\n", "@~/soul-agents/CLAUDE.md");
  assert.equal(texto, "@~/soul-agents/CLAUDE.md\n\n# Minhas regras\n");
});

test("não muda nada quando a importação já está lá, mesmo com CRLF", () => {
  assert.equal(withImportLine("@~/soul-agents/CLAUDE.md\r\n", "@~/soul-agents/CLAUDE.md").mudou, false);
});

test("reconhece um CLAUDE.md que já importa o padrão, pela importação atual ou por uma antiga", () => {
  assert.equal(alreadyImportsStandard("@~/soul-agents/CLAUDE.md\n\nSó desta conta.\n", "@~/soul-agents/CLAUDE.md"), true);
  assert.equal(alreadyImportsStandard("@~/.claude/CLAUDE.md\n", "@D:/repos/soul-agents/CLAUDE.md"), true);
});

test("um CLAUDE.md sem importação do padrão (o de antes da soulAgents) não é reconhecido", () => {
  assert.equal(alreadyImportsStandard("# CLAUDE.md\n\n## Quem eu sou\n", "@~/soul-agents/CLAUDE.md"), false);
  assert.equal(alreadyImportsStandard("", "@~/soul-agents/CLAUDE.md"), false);
});
