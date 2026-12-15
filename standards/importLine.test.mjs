import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { withImportLine, importLineOf, alreadyImportsStandard } from "./importLine.mjs";

const HOME = join("C:", "Users", "Ana");

test("soul-agents in the user's folder is imported through the ~ shortcut", () => {
  assert.equal(importLineOf(join(HOME, "soul-agents", "CLAUDE.md"), HOME), "@~/soul-agents/CLAUDE.md");
});

test("soul-agents outside the user's folder is imported through the full path, with forward slashes", () => {
  assert.equal(importLineOf(join("D:", "repos", "soul-agents", "CLAUDE.md"), HOME), "@D:/repos/soul-agents/CLAUDE.md");
});

test("a CLAUDE.md that does not exist gets only the import", () => {
  assert.deepEqual(withImportLine(null, "@~/soul-agents/CLAUDE.md"), { texto: "@~/soul-agents/CLAUDE.md\n", mudou: true });
});

test("the old import, from before soul-agents, is replaced without touching the rest", () => {
  const { texto, mudou } = withImportLine("@~/.claude/CLAUDE.md\n\nOnly in this account: answer briefly.\n", "@~/soul-agents/CLAUDE.md");
  assert.equal(mudou, true);
  assert.equal(texto, "@~/soul-agents/CLAUDE.md\n\nOnly in this account: answer briefly.\n");
});

test("a hand-written CLAUDE.md gets the import at the top and stays whole", () => {
  const { texto } = withImportLine("# Minhas regras\n", "@~/soul-agents/CLAUDE.md");
  assert.equal(texto, "@~/soul-agents/CLAUDE.md\n\n# Minhas regras\n");
});

test("changes nothing when the import is already there, even with CRLF", () => {
  assert.equal(withImportLine("@~/soul-agents/CLAUDE.md\r\n", "@~/soul-agents/CLAUDE.md").mudou, false);
});

test("recognizes a CLAUDE.md that already imports the standard, by the current import or an old one", () => {
  assert.equal(alreadyImportsStandard("@~/soul-agents/CLAUDE.md\n\nOnly in this account.\n", "@~/soul-agents/CLAUDE.md"), true);
  assert.equal(alreadyImportsStandard("@~/.claude/CLAUDE.md\n", "@D:/repos/soul-agents/CLAUDE.md"), true);
});

test("a CLAUDE.md without an import of the standard (the one from before soul-agents) is not recognized", () => {
  assert.equal(alreadyImportsStandard("# CLAUDE.md\n\n## Who I am\n", "@~/soul-agents/CLAUDE.md"), false);
  assert.equal(alreadyImportsStandard("", "@~/soul-agents/CLAUDE.md"), false);
});
