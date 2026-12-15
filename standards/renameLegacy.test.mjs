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
  writeFileSync(join(base, "EU.md"), "# Who I am\n");
  const message = renameLegacy(join(base, "EU.md"), join(base, "OWNER.md"));
  assert.match(message, /^renamed .*EU\.md to .*OWNER\.md$/);
  assert.equal(existsSync(join(base, "EU.md")), false);
  assert.equal(readFileSync(join(base, "OWNER.md"), "utf8"), "# Who I am\n");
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
  writeFileSync(join(base, "EU.md"), "old\n");
  writeFileSync(join(base, "OWNER.md"), "new\n");
  assert.match(renameLegacy(join(base, "EU.md"), join(base, "OWNER.md")), /both exist/);
  assert.equal(readFileSync(join(base, "EU.md"), "utf8"), "old\n");
  assert.equal(readFileSync(join(base, "OWNER.md"), "utf8"), "new\n");
});

test("without the old name there is nothing to do, even on a first run with nothing on disk", () => {
  const base = folder("none");
  assert.equal(renameLegacy(join(base, "EU.md"), join(base, "OWNER.md")), null);
  assert.equal(existsSync(join(base, "OWNER.md")), false);
});
