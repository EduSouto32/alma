import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { buildCopy } from "./content.mjs";
import { syncCopies } from "./copies.mjs";

const root = mkdtempSync(join(tmpdir(), "soul-agents-copias-"));
after(() => rmSync(root, { recursive: true, force: true }));

const SOURCE = `# CLAUDE.md\n\n## Who I am\n\n${"Standard world-class in every layer. ".repeat(10)}\n`;
const NOW = new Date("2026-12-09T15:30:12Z");

function agent(name, content = null) {
  const folder = join(root, name);
  mkdirSync(folder);
  if (content !== null) writeFileSync(join(folder, "AGENTS.md"), content);
  return { agente: name, pasta: folder, arquivo: "AGENTS.md" };
}

const read = ({ pasta, arquivo }) => readFileSync(join(pasta, arquivo), "utf8");
const backups = ({ pasta }) => readdirSync(pasta).filter((name) => name.includes(".before-soul-agents-"));

test("an installed agent without a file receives the copy; a non-installed agent is ignored", () => {
  const installed = agent("instalado");
  const missing = { agente: "ausente", pasta: join(root, "nao-existe"), arquivo: "AGENTS.md" };
  const warnings = syncCopies([installed, missing], SOURCE, NOW);
  assert.equal(read(installed), buildCopy(SOURCE, "instalado"));
  assert.equal(warnings.length, 1);
  assert.ok(!existsSync(missing.pasta));
});

test("a generated copy is updated without a backup, and the second time nothing changes", () => {
  const generated = agent("gerado", buildCopy("versão antiga", "gerado"));
  syncCopies([generated], SOURCE, NOW);
  assert.equal(read(generated), buildCopy(SOURCE, "gerado"));
  assert.deepEqual(backups(generated), []);
  assert.deepEqual(syncCopies([generated], SOURCE, NOW), []);
});

test("an old manual copy with an added passage is updated, and the original stays in a backup", () => {
  const original = `${SOURCE}\n## Only in Codex\n\nRule that exists only here.\n`;
  const manual = agent("manual", original);
  const [warning] = syncCopies([manual], SOURCE, NOW);
  assert.equal(read(manual), buildCopy(SOURCE, "manual"));
  assert.deepEqual(backups(manual), ["AGENTS.md.before-soul-agents-2026-12-09-153012"]);
  assert.equal(readFileSync(join(manual.pasta, backups(manual)[0]), "utf8"), original);
  assert.ok(warning.includes("before-soul-agents"), "the warning says where the backup went");
});

test("a file written by hand with other content stays intact", () => {
  const personal = agent("pessoal", "# Minhas regras\n\nUse tabs.\n");
  const [warning] = syncCopies([personal], SOURCE, NOW);
  assert.equal(read(personal), "# Minhas regras\n\nUse tabs.\n");
  assert.ok(warning.includes("written by hand"));
});

test("a failure in one agent becomes a warning and does not stop the next ones", () => {
  const broken = agent("quebrado");
  mkdirSync(join(broken.pasta, "AGENTS.md")); // a folder in the place of the file: the read fails
  const next = agent("seguinte");
  const warnings = syncCopies([broken, next], SOURCE, NOW);
  assert.ok(warnings[0].startsWith("quebrado: failed"));
  assert.equal(read(next), buildCopy(SOURCE, "seguinte"));
});

test("a generated copy that someone edited afterwards is updated, but the edit goes to a backup and the warning says so", () => {
  const edited = `${buildCopy("versão antiga", "editada")}\n## Rule someone wrote in the copy\n`;
  const target = agent("editada", edited);
  const [warning] = syncCopies([target], SOURCE, NOW);
  assert.equal(read(target), buildCopy(SOURCE, "editada"));
  assert.equal(readFileSync(join(target.pasta, backups(target)[0]), "utf8"), edited);
  assert.match(warning, /edited by hand/);
});

test("a copy of an old version of soul-agents (legacy marker without a signature) is updated without a backup", () => {
  const old = agent("marca-antiga", "<!-- padroes:gerado -->\nconteúdo antigo\n");
  syncCopies([old], SOURCE, NOW);
  assert.equal(read(old), buildCopy(SOURCE, "marca-antiga"));
  assert.deepEqual(backups(old), []);
});
