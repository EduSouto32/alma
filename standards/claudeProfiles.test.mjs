import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { syncProfiles } from "./claudeProfiles.mjs";

const root = mkdtempSync(join(tmpdir(), "soul-agents-perfis-"));
after(() => rmSync(root, { recursive: true, force: true }));

const FROM_ORCA = { type: "command", command: "orca-agent-hook.exe" };

/** A machine with the Claude outside Orca, an Orca profile and the agents folder of soul-agents. */
function machine(name, settingsOutside = {}) {
  const base = join(root, name);
  const claudeOutside = join(base, "claude");
  const orcaProfiles = join(base, "perfis");
  const profile = join(orcaProfiles, "conta1", "home");
  const globalAgents = join(base, "soul-agents", "claude", "agents");
  const hooksFolder = join(claudeOutside, "hooks");
  for (const folder of [claudeOutside, profile, globalAgents]) mkdirSync(folder, { recursive: true });
  writeFileSync(join(claudeOutside, "settings.json"), JSON.stringify(settingsOutside));
  writeFileSync(join(profile, "settings.json"), JSON.stringify({ hooks: { SessionStart: [{ hooks: [FROM_ORCA] }] } }));
  const options = { foraDoOrca: claudeOutside, perfisDoOrca: orcaProfiles, agentesGlobais: globalAgents, script: join(base, "soul-agents", "standards", "sync.mjs"), pastaDeGanchos: hooksFolder, importacao: "@~/soul-agents/CLAUDE.md" };
  return { options, profile, hooksFolder };
}

const readSettings = (folder) => JSON.parse(readFileSync(join(folder, "settings.json"), "utf8"));

test("first run: the profile imports the standard, has the agents and the hook, and the Orca ones stay", () => {
  const { options, profile } = machine("primeira");
  assert.ok(syncProfiles(options).length > 0);
  assert.equal(readFileSync(join(profile, "CLAUDE.md"), "utf8"), "@~/soul-agents/CLAUDE.md\n");
  assert.ok(lstatSync(join(profile, "agents")).isSymbolicLink());
  const start = readSettings(profile).hooks.SessionStart.flatMap((g) => g.hooks);
  assert.deepEqual(start[0], FROM_ORCA);
  assert.ok(start.some((h) => (h.args ?? []).join(" ").includes("standards/sync.mjs")));
  assert.deepEqual(syncProfiles(options), [], "the second time, silence");
});

test("a global hook that left the Claude outside Orca also leaves the profile", () => {
  const guard = (folder) => ({ type: "command", command: `python3 "${join(folder, "um-guarda", "guard.py")}"`, onFailure: "block" });
  const { options, profile, hooksFolder } = machine("gancho-removido");
  const withGuard = { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [guard(hooksFolder)] }] } };
  writeFileSync(join(options.foraDoOrca, "settings.json"), JSON.stringify(withGuard));
  syncProfiles(options);
  assert.ok(readSettings(profile).hooks.PreToolUse);

  writeFileSync(join(options.foraDoOrca, "settings.json"), "{}");
  syncProfiles(options);
  assert.equal(readSettings(profile).hooks.PreToolUse, undefined);
  assert.deepEqual(readSettings(profile).hooks.SessionStart[0].hooks[0], FROM_ORCA);
});

test("what the person wrote in the account's CLAUDE.md stays, below the import", () => {
  const { options, profile } = machine("personalizado");
  writeFileSync(join(profile, "CLAUDE.md"), "Only in this account: short answers.\n");
  syncProfiles(options);
  assert.equal(readFileSync(join(profile, "CLAUDE.md"), "utf8"), "@~/soul-agents/CLAUDE.md\n\nOnly in this account: short answers.\n");
});

test("a profile with a broken settings.json becomes a warning and the other steps carry on", () => {
  const { options, profile } = machine("quebrado");
  writeFileSync(join(profile, "settings.json"), "{ não é json");
  const changes = syncProfiles(options);
  assert.ok(changes.some((m) => m.includes("failed")));
  assert.ok(existsSync(join(profile, "CLAUDE.md")));
});
