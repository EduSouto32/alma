import assert from "node:assert/strict";
import { test } from "node:test";
import { BRAND, sufficientSource, buildCopy, canOverwrite, isGenerated } from "./content.mjs";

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
  assert.equal(isGenerated("<!-- padroes:gerado -->\nold content\n"), true);
  assert.equal(isGenerated("# My rules\n"), false);
});

test("overwrites when the file does not exist", () => {
  assert.equal(canOverwrite(null, SOURCE), true);
});

test("overwrites a copy that this script generated", () => {
  assert.equal(canOverwrite(buildCopy("old version", "Codex"), SOURCE), true);
});

test("overwrites an old manual copy of the CLAUDE.md, even with another title and CRLF", () => {
  const old = SOURCE.replace("# CLAUDE.md", "# AGENTS.md").replace(/\n/g, "\r\n") + "\r\n## Rules\r\n";
  assert.equal(canOverwrite(old, SOURCE), true);
});

test("keeps a file written by hand with other content", () => {
  assert.equal(canOverwrite("# My Gemini rules\n\nAlways use tabs.\n", SOURCE), false);
});

test("an empty source is not fit to sync", () => {
  assert.equal(sufficientSource(""), false);
  assert.equal(sufficientSource("﻿# CLAUDE.md\n\n  \n"), false);
});

test("a source with fewer than 200 characters of text is not fit; with 200, it is", () => {
  assert.equal(sufficientSource(`# CLAUDE.md\n${"a".repeat(199)}`), false);
  assert.equal(sufficientSource(`# CLAUDE.md\n${"a".repeat(200)}`), true);
});

