import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { mergeMemoryFolder } from "./mergeMemoryFolder.mjs";

const root = mkdtempSync(join(tmpdir(), "soul-agents-mesclar-"));
after(() => rmSync(root, { recursive: true, force: true }));

function folderWith(name, files) {
  const folder = join(root, name);
  mkdirSync(folder, { recursive: true });
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(join(folder, file, ".."), { recursive: true });
    writeFileSync(join(folder, file), text);
  }
  return folder;
}

test("copies what the destination does not have, subfolders included, and leaves the source intact", () => {
  const source = folderWith("o1", { "a.md": "A", "sub/b.md": "B" });
  const destination = join(root, "d1");
  const result = mergeMemoryFolder(source, destination);
  assert.equal(result.mudou, true);
  assert.equal(readFileSync(join(destination, "sub", "b.md"), "utf8"), "B");
  assert.ok(existsSync(join(source, "a.md")));
});

test("same name and same content: only one, without change", () => {
  const source = folderWith("o2", { "a.md": "A" });
  const destination = folderWith("d2", { "a.md": "A" });
  assert.deepEqual(mergeMemoryFolder(source, destination), { mudou: false, conflitos: [], ignorados: [] });
});

test("same name and different content: keeps both, with a suffix on the arrival, and repeating does not duplicate", () => {
  const source = folderWith("o3", { "a.md": "do perfil 2" });
  const destination = folderWith("d3", { "a.md": "do perfil 1" });
  const result = mergeMemoryFolder(source, destination);
  assert.deepEqual(result.conflitos, [join(destination, "a.conflito-1.md")]);
  assert.equal(readFileSync(join(destination, "a.md"), "utf8"), "do perfil 1");
  assert.equal(readFileSync(join(destination, "a.conflito-1.md"), "utf8"), "do perfil 2");
  assert.deepEqual(mergeMemoryFolder(source, destination), { mudou: false, conflitos: [], ignorados: [] });
});

test("a third different content gets the next suffix", () => {
  const destination = folderWith("d4", { "a.md": "1", "a.conflito-1.md": "2" });
  const result = mergeMemoryFolder(folderWith("o4", { "a.md": "3" }), destination);
  assert.deepEqual(result.conflitos, [join(destination, "a.conflito-2.md")]);
});

test("MEMORY.md on both sides: joins the lines without duplicating and does not become a conflict", () => {
  const source = folderWith("o5", { "MEMORY.md": "- [A](a.md)\n- [B](b.md)\n" });
  const destination = folderWith("d5", { "MEMORY.md": "- [A](a.md)\n- [C](c.md)\n" });
  const result = mergeMemoryFolder(source, destination);
  assert.deepEqual(result.conflitos, []);
  assert.equal(readFileSync(join(destination, "MEMORY.md"), "utf8"), "- [A](a.md)\n- [C](c.md)\n- [B](b.md)\n");
  assert.equal(existsSync(join(destination, "MEMORY.conflito-1.md")), false);
});

test("a conflict gets a line in the destination's MEMORY.md, with the original's description", () => {
  const source = folderWith("o6", { "fato.md": "novo" });
  const destination = folderWith("d6", { "fato.md": "velho", "MEMORY.md": "- [Fato](fato.md) — descrição\n" });
  mergeMemoryFolder(source, destination);
  assert.equal(
    readFileSync(join(destination, "MEMORY.md"), "utf8"),
    "- [Fato](fato.md) — descrição\n- [Fato](fato.conflito-1.md) — descrição (conflito)\n",
  );
  mergeMemoryFolder(source, destination);
  assert.equal(readFileSync(join(destination, "MEMORY.md"), "utf8").split("\n").length, 3);
});

test("a conflict in a destination without MEMORY.md creates the index with its line", () => {
  const destination = folderWith("d7", { "fato.md": "velho" });
  mergeMemoryFolder(folderWith("o7", { "fato.md": "novo" }), destination);
  assert.equal(readFileSync(join(destination, "MEMORY.md"), "utf8"), "- [fato.conflito-1.md](fato.conflito-1.md) (conflito)\n");
});

test("a link inside the source is not followed: it goes to the ignored list and the rest is merged", () => {
  const source = folderWith("o8", { "a.md": "A" });
  const outside = folderWith("fora8", { "segredo.md": "S" });
  symlinkSync(outside, join(source, "atalho"), "junction");
  const destination = join(root, "d8");
  const result = mergeMemoryFolder(source, destination);
  assert.deepEqual(result.ignorados, [join(source, "atalho")]);
  assert.equal(existsSync(join(destination, "atalho")), false);
  assert.equal(readFileSync(join(destination, "a.md"), "utf8"), "A");
});

test("leaves no temporary file behind", () => {
  const destination = join(root, "d9");
  mergeMemoryFolder(folderWith("o9", { "a.md": "A", "MEMORY.md": "- x\n" }), destination);
  assert.deepEqual(readdirSync(destination).sort(), ["MEMORY.md", "a.md"]);
});
