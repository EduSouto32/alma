// Each skill of soul-agents (a folder in <soul-agents>/skills) is linked into the skills folder of each installed agent that reads skills.
import { existsSync, lstatSync, mkdirSync, readdirSync, readlinkSync, unlinkSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { linkFolder } from "./linkFolder.mjs";

/**
 * Links the soul-agents skills and unlinks the ones that left it. A real folder with the same name is the person's: it stays, and becomes
 * a warning. A failure in one agent folder becomes a warning and does not stop the others.
 * @param {{ ofSoulAgents: string, folders: string[] }} skills the skills folder in soul-agents and the skills folder of each agent; the
 *   agent is installed when its folder (the one above) exists, and the skills folder is created if missing
 * @returns {string[]} what changed or needs attention, one sentence per item
 */
export function syncSkills({ ofSoulAgents, folders }) {
  const names = existsSync(ofSoulAgents)
    ? readdirSync(ofSoulAgents, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
    : [];
  const warnings = [];
  for (const folder of folders.filter((p) => existsSync(dirname(p)))) {
    try {
      if (names.length > 0) mkdirSync(folder, { recursive: true });
      if (!existsSync(folder)) continue;
      for (const name of names) {
        const link = join(folder, name);
        const done = linkFolder(link, join(ofSoulAgents, name));
        if (done) warnings.push(`Skills: ${done}`);
        else if (!lstatSync(link).isSymbolicLink()) warnings.push(`Skills: ${link} is a folder of yours; the soul-agents skill ${name} was not linked there`);
      }
      for (const orphan of orphanLinks(folder, ofSoulAgents, names)) {
        unlinkSync(orphan);
        warnings.push(`Skills: ${orphan} left soul-agents and was unlinked`);
      }
    } catch (error) {
      warnings.push(`Skills: failed in ${folder}: ${error.message}`);
    }
  }
  return warnings;
}

/** The links in the folder that point inside the soul-agents skills, for a skill that no longer exists. */
function orphanLinks(folder, skillsFolder, names) {
  const insideSoulAgents = `${resolve(skillsFolder).toLowerCase()}${sep}`;
  return readdirSync(folder, { withFileTypes: true })
    .filter((d) => d.isSymbolicLink() && !names.includes(d.name))
    .map((d) => join(folder, d.name))
    .filter((link) => `${resolve(readlinkSync(link)).toLowerCase()}${sep}`.startsWith(insideSoulAgents));
}
