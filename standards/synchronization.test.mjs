import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { machineForTest } from "./machineForTest.mjs";
import { synchronize } from "./synchronization.mjs";

const created = [];
after(() => created.forEach(({ root }) => rmSync(root, { recursive: true, force: true })));
function machine(name) {
  const locations = machineForTest(name);
  created.push(locations);
  return locations;
}

test("first run on a new clone: links Claude; the second time, silence", () => {
  const locations = machine("first");
  mkdirSync(locations.claudeOutsideOrca);
  const { refusal, warnings } = synchronize(locations);
  assert.equal(refusal, null);
  assert.ok(warnings.length > 0);
  assert.match(readFileSync(join(locations.claudeOutsideOrca, "CLAUDE.md"), "utf8"), /^@~\/.+\/CLAUDE\.md\n$|^@.+soul-agents\/CLAUDE\.md\n$/);
  assert.deepEqual(synchronize(locations), { refusal: null, warnings: [] });
});

test("an agent's copy carries the CLAUDE.md", () => {
  const locations = machine("copy");
  mkdirSync(join(locations.home, ".codex"));
  synchronize(locations);
  assert.ok(readFileSync(join(locations.home, ".codex", "AGENTS.md"), "utf8").includes("world-class in every layer"));
});

test("a machine from before the rename: ~/memoria becomes ~/memory", () => {
  const locations = machine("legacy-names");
  mkdirSync(join(locations.legacySharedMemory, "repo"), { recursive: true });
  writeFileSync(join(locations.legacySharedMemory, "repo", "MEMORY.md"), "- [A](a.md)\n");
  const { warnings } = synchronize(locations);
  assert.equal(readFileSync(join(locations.sharedMemory, "repo", "MEMORY.md"), "utf8"), "- [A](a.md)\n");
  assert.equal(warnings.filter((w) => w.startsWith("renamed ")).length, 1);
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
