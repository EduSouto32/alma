// Brings the CLAUDE.md to the instructions file of each installed agent.
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { handEdited } from "./signature.mjs";
import { buildCopy, canOverwrite, isGenerated } from "./content.mjs";
import { writeFile } from "./writeFile.mjs";
import { backupName } from "./backupName.mjs";

export const readOrNothing = (path) => (existsSync(path) ? readFileSync(path, "utf8") : null);

/**
 * A failure in one agent (read-only file, antivirus) becomes a warning and does not stop the others.
 * @returns {string[]} what changed or needs attention, one sentence per item
 */
export function syncCopies(destinations, source, now = new Date()) {
  const warnings = [];
  for (const destination of destinations) {
    try {
      const done = syncCopy(destination, source, now);
      if (done) warnings.push(done);
    } catch (error) {
      warnings.push(`${destination.agente}: failed in ${join(destination.pasta, destination.arquivo)}: ${error.message}`);
    }
  }
  return warnings;
}

function syncCopy({ agente, pasta, arquivo }, source, now) {
  if (!existsSync(pasta)) return null;

  const path = join(pasta, arquivo);
  const current = readOrNothing(path);
  const wanted = buildCopy(source, agente);
  if (current === wanted) return null;

  if (!canOverwrite(current, source)) {
    return `${agente}: ${path} was written by hand; not overwritten. Merge into the CLAUDE.md what is yours and delete the file.`;
  }

  // Without the marker, the file was not generated here; with the marker and a signature that does not match, someone edited it later.
  // In both cases it may have a hand-written passage: a backup is kept.
  const edited = current !== null && isGenerated(current) && handEdited(current);
  const backup = current !== null && (!isGenerated(current) || edited) ? backupName(path, now, existsSync) : null;
  if (backup) copyFileSync(path, backup);

  writeFile(path, wanted);
  if (current === null) return `${agente}: created ${path}`;
  const reason = edited ? "; the copy had been edited by hand (edit the CLAUDE.md or the EU.md of soul-agents, never the copy)" : "";
  return `${agente}: updated ${path}${reason}${backup ? `; what was there went to ${backup}` : ""}`;
}
