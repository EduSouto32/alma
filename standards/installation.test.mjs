import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { install } from "./installation.mjs";
import { machineForTest } from "./machineForTest.mjs";

const created = [];
after(() => created.forEach(({ root }) => rmSync(root, { recursive: true, force: true })));
function machine(name) {
  const locations = machineForTest(name);
  created.push(locations);
  return locations;
}

const SAME_SECOND = () => new Date("2026-12-09T15:30:12Z");
const options = { now: SAME_SECOND };
const backups = (folder) => readdirSync(folder).filter((name) => name.includes(".before-soul-agents-")).sort();

/** A home from before soul-agents: the old standard in the CLAUDE.md and a real agents folder. */
function oldHome(locations) {
  mkdirSync(join(locations.claudeOutsideOrca, "agents"), { recursive: true });
  writeFileSync(join(locations.claudeOutsideOrca, "CLAUDE.md"), "# CLAUDE.md old\n\nStandard from before soul-agents.\n");
  writeFileSync(join(locations.claudeOutsideOrca, "agents", "mine.md"), "mine agent\n");
}

test("first install: keeps the CLAUDE.md and agents from before, imports soul-agents and syncs", () => {
  const locations = machine("first");
  oldHome(locations);
  const { done, synchronization } = install(locations, options);
  const claude = locations.claudeOutsideOrca;
  assert.deepEqual(backups(claude), ["CLAUDE.md.before-soul-agents-2026-12-09-153012", "agents.before-soul-agents-2026-12-09-153012"]);
  assert.equal(readFileSync(join(claude, "agents.before-soul-agents-2026-12-09-153012", "mine.md"), "utf8"), "mine agent\n");
  assert.ok(lstatSync(join(claude, "agents")).isSymbolicLink());
  assert.ok(done.length >= 3);
  assert.equal(synchronization.refusal, null);
  assert.ok(existsSync(locations.ownerFile), "the sync created the OWNER.md");
});

test("again, in the same second: no new backup, and what the person wrote in the account is preserved", () => {
  const locations = machine("again");
  oldHome(locations);
  install(locations, options);
  const path = join(locations.claudeOutsideOrca, "CLAUDE.md");
  writeFileSync(path, `${readFileSync(path, "utf8")}\nThis account only.\n`);
  const { done } = install(locations, options);
  assert.deepEqual(done, []);
  assert.match(readFileSync(path, "utf8"), /This account only\./);
  assert.equal(backups(locations.claudeOutsideOrca).length, 2);
});

test("a real agents folder back in the path, in the same second, gets another backup instead of failing", () => {
  const locations = machine("collision");
  oldHome(locations);
  install(locations, options);
  const link = join(locations.claudeOutsideOrca, "agents");
  rmSync(link, { recursive: true });
  mkdirSync(link);
  install(locations, options);
  assert.ok(backups(locations.claudeOutsideOrca).includes("agents.before-soul-agents-2026-12-09-153012-2"));
});

test("in a worktree, it stops before touching anything", () => {
  const locations = machine("worktree");
  oldHome(locations);
  rmSync(join(locations.soulAgents, ".git"), { recursive: true });
  writeFileSync(join(locations.soulAgents, ".git"), "gitdir: /other/.git/worktrees/x\n");
  assert.throws(() => install(locations, options), /worktree/);
  assert.deepEqual(backups(locations.claudeOutsideOrca), []);
});
