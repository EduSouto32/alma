// Each Claude account (the one outside Orca and each Orca profile) imports the soul-agents standard, has the soul-agents agents
// and runs this synchronization when a session starts.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { withStartHook } from "./startHook.mjs";
import { withGlobalHooks, globalHooksOf } from "./globalHooks.mjs";
import { withImportLine } from "./importLine.mjs";
import { writeFile } from "./writeFile.mjs";
import { linkFolder } from "./linkFolder.mjs";

/** The Claude configuration folders that exist (the installed Claude): the one outside Orca and each Orca profile's `home`. */
export function claudeFolders(foraDoOrca, perfisDoOrca) {
  const profiles = existsSync(perfisDoOrca)
    ? readdirSync(perfisDoOrca, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => join(perfisDoOrca, d.name, "home"))
        .filter(existsSync)
    : [];
  return [foraDoOrca, ...profiles].filter((folder) => existsSync(folder));
}

const readJson = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {});
const writeJson = (path, value) => writeFile(path, `${JSON.stringify(value, null, 2)}\n`);

function ensureImport(folder, importLine) {
  const path = join(folder, "CLAUDE.md");
  const { texto, mudou } = withImportLine(existsSync(path) ? readFileSync(path, "utf8") : null, importLine);
  if (!mudou) return null;
  writeFile(path, texto);
  return `standard import in ${path}`;
}

/** A real `agents` folder (not a link) belongs to the person: it stays. Whoever keeps and links it is the installer. */
function ensureAgents(folder, globalAgents) {
  const done = linkFolder(join(folder, "agents"), globalAgents);
  return done && `agents: ${done}`;
}

function ensureHook(folder, script) {
  const path = join(folder, "settings.json");
  const { settings, mudou } = withStartHook(readJson(path), script);
  if (!mudou) return null;
  writeJson(path, settings);
  return `session-start sync in ${path}`;
}

function ensureGlobalHooks(folder, globals, hooksFolder) {
  const path = join(folder, "settings.json");
  const { settings, mudou } = withGlobalHooks(readJson(path), globals, hooksFolder);
  if (!mudou) return null;
  writeJson(path, settings);
  return `global hooks updated in ${path}`;
}

/** @returns {string[]} what changed, one sentence per item */
export function syncProfiles({ foraDoOrca, perfisDoOrca, agentesGlobais, script, pastaDeGanchos, importacao }) {
  const changes = [];
  // The hooks in ~/.claude/hooks are registered in the settings outside Orca; from there they go to each profile.
  const globals = pastaDeGanchos ? globalHooksOf(readJson(join(foraDoOrca, "settings.json")), pastaDeGanchos) : [];
  for (const folder of claudeFolders(foraDoOrca, perfisDoOrca)) {
    const isOutsideOrca = folder === foraDoOrca;
    for (const step of [
      () => ensureImport(folder, importacao),
      () => ensureAgents(folder, agentesGlobais),
      () => ensureHook(folder, script),
      () => (isOutsideOrca || !pastaDeGanchos ? null : ensureGlobalHooks(folder, globals, pastaDeGanchos)),
    ]) {
      try {
        const done = step();
        if (done) changes.push(`Claude: ${done}`);
      } catch (error) {
        changes.push(`Claude: failed in ${folder}: ${error.message}`);
      }
    }
  }
  return changes;
}
