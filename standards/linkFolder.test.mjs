import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { linkFolder } from "./linkFolder.mjs";

const root = mkdtempSync(join(tmpdir(), "soul-agents-link-"));
after(() => rmSync(root, { recursive: true, force: true }));

function folderWith(name, file) {
  const folder = join(root, name);
  mkdirSync(folder);
  writeFileSync(join(folder, file), name);
  return folder;
}

test("links when there is nothing in the path, and the second time does nothing", () => {
  const target = folderWith("target1", "a.md");
  const link = join(root, "link1");
  assert.ok(linkFolder(link, target));
  assert.equal(readFileSync(join(link, "a.md"), "utf8"), "target1");
  assert.equal(linkFolder(link, target), null);
});

test("redoes a link that points to another folder", () => {
  const old = folderWith("old", "v.md");
  const fresh = folderWith("new", "n.md");
  const link = join(root, "link2");
  linkFolder(link, old);
  assert.ok(linkFolder(link, fresh));
  assert.ok(existsSync(join(link, "n.md")));
  assert.ok(existsSync(join(old, "v.md")), "the folder the old link pointed to stays whole");
});

test("a real folder in the path stays if they do not say where to keep it", () => {
  const target = folderWith("target3", "a.md");
  const personal = folderWith("personal3", "mine.md");
  assert.equal(linkFolder(personal, target), null);
  assert.equal(lstatSync(personal).isSymbolicLink(), false);
});

test("a real folder is moved aside, never deleted, before linking", () => {
  const target = folderWith("target4", "a.md");
  const personal = folderWith("personal4", "mine.md");
  const kept = join(root, "personal4.kept");
  assert.ok(linkFolder(personal, target, kept));
  assert.equal(readFileSync(join(kept, "mine.md"), "utf8"), "personal4");
  assert.ok(existsSync(join(personal, "a.md")));
});
