import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { OWNER_MODEL, machineForTest } from "./machineForTest.mjs";
import { sincronizar } from "./synchronization.mjs";

const created = [];
after(() => created.forEach(({ raiz }) => rmSync(raiz, { recursive: true, force: true })));
function machine(name) {
  const locations = machineForTest(name);
  created.push(locations);
  return locations;
}

test("first run on a new clone: creates the EU.md from the template and links Claude; the second time, silence", () => {
  const locations = machine("primeira");
  mkdirSync(locations.claudeForaDoOrca);
  const { recusa, avisos } = sincronizar(locations);
  assert.equal(recusa, null);
  assert.equal(readFileSync(locations.eu, "utf8"), OWNER_MODEL);
  assert.ok(avisos.some((a) => a.includes("EU.md")));
  assert.match(readFileSync(join(locations.claudeForaDoOrca, "CLAUDE.md"), "utf8"), /^@~\/.+\/CLAUDE\.md\n$|^@.+soul-agents\/CLAUDE\.md\n$/);
  assert.deepEqual(sincronizar(locations), { recusa: null, avisos: [] });
});

test("the EU.md the person wrote is never touched", () => {
  const locations = machine("eu-escrito");
  writeFileSync(locations.eu, "# Quem eu sou\n\nSou dev backend.\n");
  sincronizar(locations);
  assert.equal(readFileSync(locations.eu, "utf8"), "# Quem eu sou\n\nSou dev backend.\n");
});

test("an agent's copy carries the EU.md in place of the line that imports it", () => {
  const locations = machine("copia-com-eu");
  writeFileSync(locations.eu, "# Quem eu sou\n\nSou dev backend.\n");
  mkdirSync(join(locations.casa, ".codex"));
  sincronizar(locations);
  const copy = readFileSync(join(locations.casa, ".codex", "AGENTS.md"), "utf8");
  assert.ok(copy.includes("Sou dev backend."));
  assert.ok(!copy.includes("@EU.md"));
});

test("without Claude installed, does not create its folder", () => {
  const locations = machine("sem-claude");
  assert.equal(sincronizar(locations).recusa, null);
  assert.throws(() => readFileSync(join(locations.claudeForaDoOrca, "CLAUDE.md")), /ENOENT/);
});

test("in a worktree, refuses without touching anything", () => {
  const locations = machine("worktree");
  rmSync(join(locations.soulAgents, ".git"), { recursive: true });
  writeFileSync(join(locations.soulAgents, ".git"), "gitdir: /outro/.git/worktrees/x\n");
  const { recusa, avisos } = sincronizar(locations);
  assert.match(recusa, /worktree/);
  assert.deepEqual(avisos, []);
  assert.throws(() => readFileSync(join(locations.claudeForaDoOrca, "CLAUDE.md")), /ENOENT/);
});

test("with an empty CLAUDE.md, refuses without touching anything", () => {
  const locations = machine("fonte-vazia");
  writeFileSync(locations.fonte, "");
  mkdirSync(join(locations.casa, ".codex"));
  writeFileSync(join(locations.casa, ".codex", "AGENTS.md"), "# Minhas regras\n");
  assert.match(sincronizar(locations).recusa, /empty or too short/);
  assert.equal(readFileSync(join(locations.casa, ".codex", "AGENTS.md"), "utf8"), "# Minhas regras\n");
});
