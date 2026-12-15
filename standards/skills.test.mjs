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
  return { daAlma: skillsFolder, instalado: installed, ausente: join(base, "codex", "skills") };
}

test("links each soul-agents skill into the installed agent, ignores the one that is not installed, and the second time stays silent", () => {
  const { daAlma, instalado, ausente } = scenario("liga", ["review-screen", "frontend-feature"]);
  const warnings = syncSkills({ daAlma, pastas: [instalado, ausente] });
  assert.equal(warnings.length, 2);
  assert.equal(readFileSync(join(instalado, "review-screen", "SKILL.md"), "utf8"), "# review-screen\n");
  assert.ok(!existsSync(ausente));
  assert.deepEqual(syncSkills({ daAlma, pastas: [instalado, ausente] }), []);
});

test("installed agent without the skills folder: it is created and the skills linked", () => {
  const { daAlma, ausente } = scenario("sem-pasta", ["review-screen"]);
  mkdirSync(join(ausente, ".."), { recursive: true });
  syncSkills({ daAlma, pastas: [ausente] });
  assert.ok(lstatSync(join(ausente, "review-screen")).isSymbolicLink());
});

test("a real folder with the name of a soul-agents skill is the person's: it stays, and becomes a warning", () => {
  const { daAlma, instalado } = scenario("pessoal", ["review-screen"]);
  mkdirSync(join(instalado, "review-screen"));
  writeFileSync(join(instalado, "review-screen", "SKILL.md"), "minha\n");
  const [warning] = syncSkills({ daAlma, pastas: [instalado] });
  assert.match(warning, /is a folder of yours/);
  assert.equal(lstatSync(join(instalado, "review-screen")).isSymbolicLink(), false);
  assert.equal(readFileSync(join(instalado, "review-screen", "SKILL.md"), "utf8"), "minha\n");
});

test("a skill that left soul-agents is unlinked; links pointing outside soul-agents stay", () => {
  const { daAlma, instalado } = scenario("orfa", ["fica", "sai"]);
  const outside = join(root, "orfa", "outra-skill");
  mkdirSync(outside);
  symlinkSync(outside, join(instalado, "de-fora"), "junction");
  syncSkills({ daAlma, pastas: [instalado] });
  rmSync(join(daAlma, "sai"), { recursive: true });
  const warnings = syncSkills({ daAlma, pastas: [instalado] });
  assert.deepEqual(warnings, [`Skills: ${join(instalado, "sai")} left soul-agents and was unlinked`]);
  assert.ok(lstatSync(join(instalado, "fica")).isSymbolicLink());
  assert.ok(lstatSync(join(instalado, "de-fora")).isSymbolicLink());
});

test("without the skills folder in soul-agents, does nothing", () => {
  const { instalado } = scenario("sem-skills", []);
  assert.deepEqual(syncSkills({ daAlma: join(root, "nao-existe"), pastas: [instalado] }), []);
});
