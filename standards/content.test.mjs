import assert from "node:assert/strict";
import { test } from "node:test";
import { BRAND, withOwner, sufficientSource, buildCopy, canOverwrite, isGenerated } from "./content.mjs";

const SOURCE = "# CLAUDE.md\n\n## Who I am\n\nI am a backend dev and I want code, not long explanations.\n";

test("the copy carries the marker, the agent's name and the whole CLAUDE.md", () => {
  const copy = buildCopy(SOURCE, "Gemini");
  assert.ok(copy.startsWith(BRAND));
  assert.ok(copy.includes("Copy for Gemini"));
  assert.ok(copy.endsWith(SOURCE));
});

test("the copy does not carry the source's BOM", () => {
  assert.ok(!buildCopy(`﻿${SOURCE}`, "Codex").includes("﻿"));
});

test("a copy generated with the current marker or the legacy one is recognized as generated", () => {
  assert.equal(isGenerated(buildCopy(SOURCE, "Codex")), true);
  assert.equal(isGenerated("<!-- padroes:gerado -->\nconteúdo antigo\n"), true);
  assert.equal(isGenerated("# Minhas regras\n"), false);
});

test("overwrites when the file does not exist", () => {
  assert.equal(canOverwrite(null, SOURCE), true);
});

test("overwrites a copy that this script generated", () => {
  assert.equal(canOverwrite(buildCopy("versão antiga", "Codex"), SOURCE), true);
});

test("overwrites an old manual copy of the CLAUDE.md, even with another title and CRLF", () => {
  const old = SOURCE.replace("# CLAUDE.md", "# AGENTS.md").replace(/\n/g, "\r\n") + "\r\n## Rules\r\n";
  assert.equal(canOverwrite(old, SOURCE), true);
});

test("keeps a file written by hand with other content", () => {
  assert.equal(canOverwrite("# Minhas regras do Gemini\n\nUse sempre tabs.\n", SOURCE), false);
});

test("an empty source is not fit to sync", () => {
  assert.equal(sufficientSource(""), false);
  assert.equal(sufficientSource("﻿# CLAUDE.md\n\n  \n"), false);
});

test("a source with fewer than 200 characters of text is not fit; with 200, it is", () => {
  assert.equal(sufficientSource(`# CLAUDE.md\n${"a".repeat(199)}`), false);
  assert.equal(sufficientSource(`# CLAUDE.md\n${"a".repeat(200)}`), true);
});

test("in the copies, the line that imports the EU.md becomes its text, without BOM", () => {
  const source = "# Padrão\n\nRegras.\n\n@EU.md\n";
  assert.equal(withOwner(source, "﻿# Quem eu sou\n\nSou dev.\n\n"), "# Padrão\n\nRegras.\n\n# Quem eu sou\n\nSou dev.\n");
});

test("without an EU.md, the import line disappears from the copies", () => {
  assert.equal(withOwner("# Padrão\n\n@EU.md\n", null), "# Padrão\n\n\n");
});

test("only the whole line counts: a mention of @EU.md in the middle of the text stays", () => {
  const source = "O `@EU.md` no fim importa o que é seu.\n";
  assert.equal(withOwner(source, "x"), source);
});

test("the import line with CRLF is also replaced", () => {
  assert.equal(withOwner("# Padrão\r\n@EU.md\r\n", "Sou dev."), "# Padrão\r\nSou dev.\n");
});
