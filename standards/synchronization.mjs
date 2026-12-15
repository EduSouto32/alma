// The whole synchronization over a set of locations: takes the soul-agents standard to every agent and every Claude account.
// The locations come in as parameters (the real machine, or a temporary folder in the tests).
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { withOwner, sufficientSource } from "./content.mjs";
import { readOrNothing, syncCopies } from "./copies.mjs";
import { importLineOf } from "./importLine.mjs";
import { syncMemory } from "./sharedMemory.mjs";
import { claudeFolders, syncProfiles } from "./claudeProfiles.mjs";
import { syncSkills } from "./skills.mjs";
import { isWorktree } from "./worktree.mjs";

/**
 * @returns {{ recusa: string | null, avisos: string[] }} why it did not sync, or what changed (one sentence per item)
 */
export function sincronizar(locations) {
  if (isWorktree(locations.soulAgents)) {
    return { recusa: `${locations.soulAgents} is a worktree; sync from the soul-agents main folder.`, avisos: [] };
  }
  const source = readFileSync(locations.fonte, "utf8");
  if (!sufficientSource(source)) {
    return { recusa: `${locations.fonte} is empty or too short; nothing was synced. Check the file.`, avisos: [] };
  }

  const owner = ensureOwner(locations);
  const standard = withOwner(source, readOrNothing(locations.eu));
  const avisos = [
    ...(owner ? [owner] : []),
    ...syncCopies(locations.destinos, standard),
    ...syncSkills(locations.skills),
    ...syncProfiles({
      foraDoOrca: locations.claudeForaDoOrca,
      perfisDoOrca: locations.perfisDoOrca,
      agentesGlobais: locations.agentesDoClaude,
      script: locations.script,
      pastaDeGanchos: locations.pastaDeGanchos,
      importacao: importLineOf(locations.fonte, locations.casa),
    }),
    ...syncMemory({ claudeFolders: claudeFolders(locations.claudeForaDoOrca, locations.perfisDoOrca), sharedMemory: locations.sharedMemory }),
  ];
  return { recusa: null, avisos };
}

/** Whoever has just cloned gets an EU.md from the template. An EU.md that already exists belongs to the person: it is never touched. */
function ensureOwner({ eu, modeloDoEu }) {
  if (existsSync(eu) || !existsSync(modeloDoEu)) return null;
  copyFileSync(modeloDoEu, eu);
  return `created ${eu} from the template: write in it who you are and how you work`;
}
