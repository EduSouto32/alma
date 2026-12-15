import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { renameLegacy } from "./renameLegacy.mjs";

const root = mkdtempSync(join(tmpdir(), "soul-agents-legacy-"));
after(() => rmSync(root, { recursive: true, force: true }));
const folder = (name) => {
  const path = join(root, name);
  mkdirSync(path);
  return path;
};

test("only the old name exists: the file moves to the new name with its content, and it says so", () => {
  const base = folder("file");
  writeFileSync(join(base, "old.md"), "# Who I am\n");
  const message = renameLegacy(join(base, "old.md"), join(base, "new.md"));
  assert.match(message, /^renamed .*old\.md to .*new\.md$/);
  assert.equal(existsSync(join(base, "old.md")), false);
  assert.equal(readFileSync(join(base, "new.md"), "utf8"), "# Who I am\n");
});

test("a folder moves whole, with what is inside it", () => {
  const base = folder("dir");
  mkdirSync(join(base, "memoria", "repo"), { recursive: true });
  writeFileSync(join(base, "memoria", "repo", "MEMORY.md"), "- [A](a.md)\n");
  renameLegacy(join(base, "memoria"), join(base, "memory"));
  assert.equal(readFileSync(join(base, "memory", "repo", "MEMORY.md"), "utf8"), "- [A](a.md)\n");
});

test("both names exist: nothing is touched and the message says what to do", () => {
  const base = folder("both");
  writeFileSync(join(base, "old.md"), "old\n");
  writeFileSync(join(base, "new.md"), "new\n");
  assert.match(renameLegacy(join(base, "old.md"), join(base, "new.md")), /both exist/);
  assert.equal(readFileSync(join(base, "old.md"), "utf8"), "old\n");
  assert.equal(readFileSync(join(base, "new.md"), "utf8"), "new\n");
});

test("without the old name there is nothing to do, even on a first run with nothing on disk", () => {
  const base = folder("none");
  assert.equal(renameLegacy(join(base, "old.md"), join(base, "new.md")), null);
  assert.equal(existsSync(join(base, "new.md")), false);
});
