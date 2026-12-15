import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { OWNER_MODEL, machineForTest } from "./machineForTest.mjs";
import { synchronize } from "./synchronization.mjs";

const created = [];
after(() => created.forEach(({ root }) => rmSync(root, { recursive: true, force: true })));
function machine(name) {
  const locations = machineForTest(name);
  created.push(locations);
  return locations;
}

test("first run on a new clone: creates the OWNER.md from the template and links Claude; the second time, silence", () => {
  const locations = machine("first");
  mkdirSync(locations.claudeOutsideOrca);
  const { refusal, warnings } = synchronize(locations);
  assert.equal(refusal, null);
  assert.equal(readFileSync(locations.ownerFile, "utf8"), OWNER_MODEL);
  assert.ok(warnings.some((a) => a.includes("OWNER.md")));
  assert.match(readFileSync(join(locations.claudeOutsideOrca, "CLAUDE.md"), "utf8"), /^@~\/.+\/CLAUDE\.md\n$|^@.+soul-agents\/CLAUDE\.md\n$/);
  assert.deepEqual(synchronize(locations), { refusal: null, warnings: [] });
});

test("the OWNER.md the person wrote is never touched", () => {
  const locations = machine("owner-written");
  writeFileSync(locations.ownerFile, "# Who I am\n\nI am a backend dev.\n");
  synchronize(locations);
  assert.equal(readFileSync(locations.ownerFile, "utf8"), "# Who I am\n\nI am a backend dev.\n");
});

test("an agent's copy carries the OWNER.md in place of the line that imports it", () => {
  const locations = machine("copy-with-owner");
  writeFileSync(locations.ownerFile, "# Who I am\n\nI am a backend dev.\n");
  mkdirSync(join(locations.home, ".codex"));
  synchronize(locations);
  const copy = readFileSync(join(locations.home, ".codex", "AGENTS.md"), "utf8");
  assert.ok(copy.includes("I am a backend dev."));
  assert.ok(!copy.includes("@OWNER.md"));
});

test("a clone from before the rename: EU.md becomes OWNER.md instead of a new one from the template, and ~/memoria becomes ~/memory", () => {
  const locations = machine("legacy-names");
  writeFileSync(locations.legacyOwnerFile, "# Who I am\n\nI am a backend dev.\n");
  mkdirSync(join(locations.legacySharedMemory, "repo"), { recursive: true });
  writeFileSync(join(locations.legacySharedMemory, "repo", "MEMORY.md"), "- [A](a.md)\n");
  mkdirSync(join(locations.home, ".codex"));
  const { warnings } = synchronize(locations);
  assert.equal(readFileSync(locations.ownerFile, "utf8"), "# Who I am\n\nI am a backend dev.\n");
  assert.equal(readFileSync(join(locations.sharedMemory, "repo", "MEMORY.md"), "utf8"), "- [A](a.md)\n");
  assert.ok(readFileSync(join(locations.home, ".codex", "AGENTS.md"), "utf8").includes("I am a backend dev."));
  assert.equal(warnings.filter((w) => w.startsWith("renamed ")).length, 2);
  assert.ok(!warnings.some((w) => w.startsWith("created ")), "the template does not overwrite the owner's file");
});

test("without Claude installed, does not create its folder", () => {
  const locations = machine("no-claude");
  assert.equal(synchronize(locations).refusal, null);
  assert.throws(() => readFileSync(join(locations.claudeOutsideOrca, "CLAUDE.md")), /ENOENT/);
});

test("in a worktree, refuses without touching anything", () => {
  const locations = machine("worktree");
  rmSync(join(locations.soulAgents, ".git"), { recursive: true });
  writeFileSync(join(locations.soulAgents, ".git"), "gitdir: /other/.git/worktrees/x\n");
  const { refusal, warnings } = synchronize(locations);
  assert.match(refusal, /worktree/);
  assert.deepEqual(warnings, []);
  assert.throws(() => readFileSync(join(locations.claudeOutsideOrca, "CLAUDE.md")), /ENOENT/);
});

test("with an empty CLAUDE.md, refuses without touching anything", () => {
  const locations = machine("empty-source");
  writeFileSync(locations.source, "");
  mkdirSync(join(locations.home, ".codex"));
  writeFileSync(join(locations.home, ".codex", "AGENTS.md"), "# My rules\n");
  assert.match(synchronize(locations).refusal, /empty or too short/);
  assert.equal(readFileSync(join(locations.home, ".codex", "AGENTS.md"), "utf8"), "# My rules\n");
});
