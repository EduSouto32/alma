// Prepares a machine to follow the soul-agents. Whatever was already in the way (a CLAUDE.md, an agents folder) is not deleted:
// it goes to <name>.before-soul-agents-<date>-<time>. The locations come in as parameters (the real machine, or a temporary folder in the tests).
import { existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { writeFile } from "./writeFile.mjs";
import { withImportLine, importLineOf, alreadyImportsStandard } from "./importLine.mjs";
import { linkFolder } from "./linkFolder.mjs";
import { backupName } from "./backupName.mjs";
import { synchronize } from "./synchronization.mjs";
import { isWorktree } from "./worktree.mjs";

/** @returns {{ done: string[], synchronization: { refusal: string | null, warnings: string[] } }} */
export function install(locations, { now = () => new Date() } = {}) {
  if (isWorktree(locations.soulAgents)) throw new Error(`${locations.soulAgents} is a worktree; install from the soul-agents main folder.`);

  const nextBackup = (path) => backupName(path, now(), existsSync);
  const done = [
    ...prepareClaudeMd(locations, nextBackup),
    ...prepareClaudeAgents(locations, nextBackup),
  ];
  return { done, synchronization: synchronize(locations) };
}

function setAside(path, nextBackup) {
  const destination = nextBackup(path);
  renameSync(path, destination);
  return `moved ${path} to ${destination}`;
}

/**
 * The CLAUDE.md of Claude outside Orca imports soul-agents. The one from before soul-agents (no import, usually the whole old
 * standard) is set aside and replaced by the import; the one of someone who already uses soul-agents only gets the right
 * import, as in the sync, and what the person wrote in it stays.
 */
function prepareClaudeMd({ claudeOutsideOrca, source, home }, nextBackup) {
  const path = join(claudeOutsideOrca, "CLAUDE.md");
  const importLine = importLineOf(source, home);
  const current = existsSync(path) ? readFileSync(path, "utf8") : null;
  if (current !== null && alreadyImportsStandard(current, importLine)) {
    const { text, changed } = withImportLine(current, importLine);
    if (!changed) return [];
    writeFile(path, text);
    return [`${path} imports ${source}`];
  }
  const done = current === null ? [] : [setAside(path, nextBackup)];
  mkdirSync(claudeOutsideOrca, { recursive: true });
  writeFile(path, `${importLine}\n`);
  return [...done, `${path} imports ${source}`];
}

function prepareClaudeAgents({ claudeOutsideOrca, claudeAgents }, nextBackup) {
  const link = join(claudeOutsideOrca, "agents");
  const done = linkFolder(link, claudeAgents, nextBackup(link));
  return done ? [done] : [];
}
