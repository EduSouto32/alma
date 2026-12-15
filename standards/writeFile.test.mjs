import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { writeFile } from "./writeFile.mjs";

const root = mkdtempSync(join(tmpdir(), "soul-agents-gravar-"));
after(() => rmSync(root, { recursive: true, force: true }));

test("creates the file that does not exist, leaving no temporary file", () => {
  const folder = join(root, "novo");
  mkdirSync(folder);
  writeFile(join(folder, "a.md"), "conteúdo\n");
  assert.equal(readFileSync(join(folder, "a.md"), "utf8"), "conteúdo\n");
  assert.deepEqual(readdirSync(folder), ["a.md"]);
});

test("replaces the file that exists with the whole new content", () => {
  const path = join(root, "settings.json");
  writeFileSync(path, '{ "antigo": true }\n');
  writeFile(path, '{ "novo": true }\n');
  assert.equal(readFileSync(path, "utf8"), '{ "novo": true }\n');
});

test("on failure, the error rises and no temporary file is left", () => {
  const folder = join(root, "falha");
  mkdirSync(join(folder, "ocupado"), { recursive: true }); // a folder in the place of the file: the swap fails
  assert.throws(() => writeFile(join(folder, "ocupado"), "x"));
  assert.deepEqual(readdirSync(folder), ["ocupado"]);
});

test("in a folder that does not exist, the error rises without creating anything", () => {
  assert.throws(() => writeFile(join(root, "nao-existe", "a.md"), "x"), /ENOENT/);
});
