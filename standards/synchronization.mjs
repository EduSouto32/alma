// The whole synchronization over a set of locations: takes the soul-agents standard to every agent and every Claude account.
// The locations come in as parameters (the real machine, or a temporary folder in the tests).
import { readFileSync } from "node:fs";
import { sufficientSource } from "./content.mjs";
import { syncCopies } from "./copies.mjs";
import { importLineOf } from "./importLine.mjs";
import { syncMemory } from "./sharedMemory.mjs";
import { claudeFolders, syncProfiles } from "./claudeProfiles.mjs";
import { syncSkills } from "./skills.mjs";
import { isWorktree } from "./worktree.mjs";
import { renameLegacy } from "./renameLegacy.mjs";

/**
 * @returns {{ refusal: string | null, warnings: string[] }} why it did not sync, or what changed (one sentence per item)
 */
export function synchronize(locations) {
  if (isWorktree(locations.soulAgents)) {
    return { refusal: `${locations.soulAgents} is a worktree; sync from the soul-agents main folder.`, warnings: [] };
  }
  const source = readFileSync(locations.source, "utf8");
  if (!sufficientSource(source)) {
    return { refusal: `${locations.source} is empty or too short; nothing was synced. Check the file.`, warnings: [] };
  }

  const renamed = renameLegacy(locations.legacySharedMemory, locations.sharedMemory);
  const warnings = [
    ...(renamed ? [renamed] : []),
    ...syncCopies(locations.destinations, source),
    ...syncSkills(locations.skills),
    ...syncProfiles({
      outsideOrca: locations.claudeOutsideOrca,
      orcaProfiles: locations.orcaProfiles,
      globalAgents: locations.claudeAgents,
      script: locations.script,
      hooksFolder: locations.hooksFolder,
      importLine: importLineOf(locations.source, locations.home),
    }),
    ...syncMemory({ claudeFolders: claudeFolders(locations.claudeOutsideOrca, locations.orcaProfiles), sharedMemory: locations.sharedMemory }),
  ];
  return { refusal: null, warnings };
}

