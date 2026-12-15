import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { slugCwd } from "./slugCwd.mjs";

const root = mkdtempSync(join(tmpdir(), "soul-agents-cwd-"));
after(() => rmSync(root, { recursive: true, force: true }));

function slugWith(name, transcripts) {
  const folder = join(root, name);
  mkdirSync(folder);
  for (const [file, lines] of Object.entries(transcripts)) writeFileSync(join(folder, file), lines.join("\n") + "\n");
  return folder;
}

test("finds the cwd after lines that do not carry it or that are not JSON", () => {
  const folder = slugWith("a", { "s.jsonl": ['{"type":"summary"}', "junk", '{"cwd":"/projects/x"}'] });
  assert.equal(slugCwd(folder), "/projects/x");
});

test("a slug without a transcript or without a cwd: null", () => {
  assert.equal(slugCwd(slugWith("b", {})), null);
  assert.equal(slugCwd(slugWith("c", { "s.jsonl": ['{"type":"summary"}'] })), null);
});
