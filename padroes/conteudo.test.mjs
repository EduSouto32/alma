import assert from "node:assert/strict";
import { test } from "node:test";
import { MARCA, comEu, fonteSuficiente, montarCopia, podeSobrescrever } from "./conteudo.mjs";

const FONTE = "# CLAUDE.md\n\n## Quem eu sou\n\nSou fundador e CTO. Construo porque não consigo não construir.\n";

test("a cópia traz a marca, o nome do agente e o CLAUDE.md inteiro", () => {
  const copia = montarCopia(FONTE, "Gemini");
  assert.ok(copia.startsWith(MARCA));
  assert.ok(copia.includes("Cópia para Gemini"));
  assert.ok(copia.endsWith(FONTE));
});

test("com o Orbit instalado, as leis dele vêm depois do CLAUDE.md, sem BOM", () => {
  const leis = "# HM Orbit\n\n1. Evidência antes de afirmação.\n";
  const copia = montarCopia(FONTE, "Codex", `﻿${leis}`);
  assert.ok(copia.indexOf("## Quem eu sou") < copia.indexOf("# HM Orbit"));
  assert.ok(copia.endsWith(leis));
  assert.ok(!copia.includes("﻿"));
});

test("sem o Orbit, a cópia termina no CLAUDE.md", () => {
  assert.equal(montarCopia(FONTE, "Codex", null), montarCopia(FONTE, "Codex"));
});

test("a cópia não carrega o BOM da fonte", () => {
  assert.ok(!montarCopia(`\uFEFF${FONTE}`, "Codex").includes("\uFEFF"));
});

test("sobrescreve quando o arquivo não existe", () => {
  assert.equal(podeSobrescrever(null, FONTE), true);
});

test("sobrescreve uma cópia que este script gerou", () => {
  assert.equal(podeSobrescrever(montarCopia("versão antiga", "Codex"), FONTE), true);
});

test("sobrescreve uma cópia manual antiga do CLAUDE.md, mesmo com outro título e CRLF", () => {
  const antiga = FONTE.replace("# CLAUDE.md", "# AGENTS.md").replace(/\n/g, "\r\n") + "\r\n## Regras\r\n";
  assert.equal(podeSobrescrever(antiga, FONTE), true);
});

test("preserva um arquivo escrito à mão com outro conteúdo", () => {
  assert.equal(podeSobrescrever("# Minhas regras do Gemini\n\nUse sempre tabs.\n", FONTE), false);
});

test("uma fonte vazia não serve para sincronizar", () => {
  assert.equal(fonteSuficiente(""), false);
  assert.equal(fonteSuficiente("\uFEFF# CLAUDE.md\n\n  \n"), false);
});

test("uma fonte com menos de 200 caracteres de texto não serve; com 200, serve", () => {
  assert.equal(fonteSuficiente(`# CLAUDE.md\n${"a".repeat(199)}`), false);
  assert.equal(fonteSuficiente(`# CLAUDE.md\n${"a".repeat(200)}`), true);
});

test("uma fonte vazia não serve para sincronizar", () => {
  assert.equal(fonteSuficiente(""), false);
  assert.equal(fonteSuficiente("﻿# CLAUDE.md\n\n  \n"), false);
});

test("uma fonte com menos de 200 caracteres de texto não serve; com 200, serve", () => {
  assert.equal(fonteSuficiente(`# CLAUDE.md\n${"a".repeat(199)}`), false);
  assert.equal(fonteSuficiente(`# CLAUDE.md\n${"a".repeat(200)}`), true);
});

test("nas cópias, a linha que importa o EU.md vira o texto dele, sem BOM", () => {
  const fonte = "# Padrão\n\nRegras.\n\n@EU.md\n";
  assert.equal(comEu(fonte, "﻿# Quem eu sou\n\nSou dev.\n\n"), "# Padrão\n\nRegras.\n\n# Quem eu sou\n\nSou dev.\n");
});

test("sem EU.md, a linha de importação some das cópias", () => {
  assert.equal(comEu("# Padrão\n\n@EU.md\n", null), "# Padrão\n\n\n");
});

test("só a linha inteira conta: uma menção a @EU.md no meio do texto fica", () => {
  const fonte = "O `@EU.md` no fim importa o que é seu.\n";
  assert.equal(comEu(fonte, "x"), fonte);
});

test("a linha de importação com CRLF também é trocada", () => {
  assert.equal(comEu("# Padrão\r\n@EU.md\r\n", "Sou dev."), "# Padrão\r\nSou dev.\n");
});
