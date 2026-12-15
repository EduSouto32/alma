import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { instalar } from "./installation.mjs";
import { machineForTest } from "./machineForTest.mjs";

const created = [];
after(() => created.forEach(({ raiz }) => rmSync(raiz, { recursive: true, force: true })));
function machine(name) {
  const locations = machineForTest(name);
  created.push(locations);
  return locations;
}

const SAME_SECOND = () => new Date("2026-12-09T15:30:12Z");
const options = { agora: SAME_SECOND };
const backups = (folder) => readdirSync(folder).filter((name) => name.includes(".before-soul-agents-")).sort();

/** A home from before soul-agents: the old standard in the CLAUDE.md and a real agents folder. */
function oldHome(locations) {
  mkdirSync(join(locations.claudeForaDoOrca, "agents"), { recursive: true });
  writeFileSync(join(locations.claudeForaDoOrca, "CLAUDE.md"), "# CLAUDE.md antigo\n\nPadrão de antes da soul-agents.\n");
  writeFileSync(join(locations.claudeForaDoOrca, "agents", "meu.md"), "meu agente\n");
}

test("first install: keeps the CLAUDE.md and agents from before, imports soul-agents and syncs", () => {
  const locations = machine("primeira");
  oldHome(locations);
  const { feito, sincronizacao } = instalar(locations, options);
  const claude = locations.claudeForaDoOrca;
  assert.deepEqual(backups(claude), ["CLAUDE.md.before-soul-agents-2026-12-09-153012", "agents.before-soul-agents-2026-12-09-153012"]);
  assert.equal(readFileSync(join(claude, "agents.before-soul-agents-2026-12-09-153012", "meu.md"), "utf8"), "meu agente\n");
  assert.ok(lstatSync(join(claude, "agents")).isSymbolicLink());
  assert.ok(feito.length >= 3);
  assert.equal(sincronizacao.recusa, null);
  assert.ok(existsSync(locations.eu), "the sync created the EU.md");
});

test("again, in the same second: no new backup, and what the person wrote in the account is preserved", () => {
  const locations = machine("de-novo");
  oldHome(locations);
  instalar(locations, options);
  const path = join(locations.claudeForaDoOrca, "CLAUDE.md");
  writeFileSync(path, `${readFileSync(path, "utf8")}\nSó desta conta.\n`);
  const { feito } = instalar(locations, options);
  assert.deepEqual(feito, []);
  assert.match(readFileSync(path, "utf8"), /Só desta conta\./);
  assert.equal(backups(locations.claudeForaDoOrca).length, 2);
});

test("a real agents folder back in the path, in the same second, gets another backup instead of failing", () => {
  const locations = machine("colisao");
  oldHome(locations);
  instalar(locations, options);
  const link = join(locations.claudeForaDoOrca, "agents");
  rmSync(link, { recursive: true });
  mkdirSync(link);
  instalar(locations, options);
  assert.ok(backups(locations.claudeForaDoOrca).includes("agents.before-soul-agents-2026-12-09-153012-2"));
});

test("in a worktree, it stops before touching anything", () => {
  const locations = machine("worktree");
  oldHome(locations);
  rmSync(join(locations.soulAgents, ".git"), { recursive: true });
  writeFileSync(join(locations.soulAgents, ".git"), "gitdir: /outro/.git/worktrees/x\n");
  assert.throws(() => instalar(locations, options), /worktree/);
  assert.deepEqual(backups(locations.claudeForaDoOrca), []);
});
