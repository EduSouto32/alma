import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { syncSkills } from "./skills.mjs";

const root = mkdtempSync(join(tmpdir(), "soul-agents-skills-"));
after(() => rmSync(root, { recursive: true, force: true }));

/** A soul-agents with the given skills, and the skills folder of an installed agent (and of one that is not installed). */
function scenario(name, skills) {
  const base = join(root, name);
  const skillsFolder = join(base, "soul-agents", "skills");
  for (const skill of skills) {
    mkdirSync(join(skillsFolder, skill), { recursive: true });
    writeFileSync(join(skillsFolder, skill, "SKILL.md"), `# ${skill}\n`);
  }
  const installed = join(base, "claude", "skills");
  mkdirSync(installed, { recursive: true });
  return { ofSoulAgents: skillsFolder, installed, missing: join(base, "codex", "skills") };
}

test("links each soul-agents skill into the installed agent, ignores the one that is not installed, and the second time stays silent", () => {
  const { ofSoulAgents, installed, missing } = scenario("link", ["review-screen", "frontend-feature"]);
  const warnings = syncSkills({ ofSoulAgents, folders: [installed, missing] });
  assert.equal(warnings.length, 2);
  assert.equal(readFileSync(join(installed, "review-screen", "SKILL.md"), "utf8"), "# review-screen\n");
  assert.ok(!existsSync(missing));
  assert.deepEqual(syncSkills({ ofSoulAgents, folders: [installed, missing] }), []);
});

test("installed agent without the skills folder: it is created and the skills linked", () => {
  const { ofSoulAgents, missing } = scenario("no-folder", ["review-screen"]);
  mkdirSync(join(missing, ".."), { recursive: true });
  syncSkills({ ofSoulAgents, folders: [missing] });
  assert.ok(lstatSync(join(missing, "review-screen")).isSymbolicLink());
});

test("a real folder with the name of a soul-agents skill is the person's: it stays, and becomes a warning", () => {
  const { ofSoulAgents, installed } = scenario("personal", ["review-screen"]);
  mkdirSync(join(installed, "review-screen"));
  writeFileSync(join(installed, "review-screen", "SKILL.md"), "mine\n");
  const [warning] = syncSkills({ ofSoulAgents, folders: [installed] });
  assert.match(warning, /is a folder of yours/);
  assert.equal(lstatSync(join(installed, "review-screen")).isSymbolicLink(), false);
  assert.equal(readFileSync(join(installed, "review-screen", "SKILL.md"), "utf8"), "mine\n");
});

test("a skill that left soul-agents is unlinked; links pointing outside soul-agents stay", () => {
  const { ofSoulAgents, installed } = scenario("orphan", ["stays", "sai"]);
  const outside = join(root, "orphan", "other-skill");
  mkdirSync(outside);
  symlinkSync(outside, join(installed, "from-outside"), "junction");
  syncSkills({ ofSoulAgents, folders: [installed] });
  rmSync(join(ofSoulAgents, "sai"), { recursive: true });
  const warnings = syncSkills({ ofSoulAgents, folders: [installed] });
  assert.deepEqual(warnings, [`Skills: ${join(installed, "sai")} left soul-agents and was unlinked`]);
  assert.ok(lstatSync(join(installed, "stays")).isSymbolicLink());
  assert.ok(lstatSync(join(installed, "from-outside")).isSymbolicLink());
});

test("without the skills folder in soul-agents, does nothing", () => {
  const { installed } = scenario("no-skills", []);
  assert.deepEqual(syncSkills({ ofSoulAgents: join(root, "does-not-exist"), folders: [installed] }), []);
});
