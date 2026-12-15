// Prepares a machine to follow the soul-agents. Whatever was already in the way (a CLAUDE.md, an agents folder) is not deleted:
// it goes to <name>.before-soul-agents-<date>-<time>. The locations come in as parameters (the real machine, or a temporary folder in the tests).
import { existsSync, mkdirSync, readFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { writeFile } from "./writeFile.mjs";
import { withImportLine, importLineOf, alreadyImportsStandard } from "./importLine.mjs";
import { linkFolder } from "./linkFolder.mjs";
import { backupName } from "./backupName.mjs";
import { sincronizar } from "./synchronization.mjs";
import { isWorktree } from "./worktree.mjs";

/** @returns {{ feito: string[], sincronizacao: { recusa: string | null, avisos: string[] } }} */
export function instalar(locations, { agora = () => new Date() } = {}) {
  if (isWorktree(locations.soulAgents)) throw new Error(`${locations.soulAgents} is a worktree; install from the soul-agents main folder.`);

  const nextBackup = (path) => backupName(path, agora(), existsSync);
  const feito = [
    ...prepareClaudeMd(locations, nextBackup),
    ...prepareClaudeAgents(locations, nextBackup),
  ];
  return { feito, sincronizacao: sincronizar(locations) };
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
function prepareClaudeMd({ claudeForaDoOrca, fonte, casa }, nextBackup) {
  const path = join(claudeForaDoOrca, "CLAUDE.md");
  const importLine = importLineOf(fonte, casa);
  const current = existsSync(path) ? readFileSync(path, "utf8") : null;
  if (current !== null && alreadyImportsStandard(current, importLine)) {
    const { texto, mudou } = withImportLine(current, importLine);
    if (!mudou) return [];
    writeFile(path, texto);
    return [`${path} imports ${fonte}`];
  }
  const done = current === null ? [] : [setAside(path, nextBackup)];
  mkdirSync(claudeForaDoOrca, { recursive: true });
  writeFile(path, `${importLine}\n`);
  return [...done, `${path} imports ${fonte}`];
}

function prepareClaudeAgents({ claudeForaDoOrca, agentesDoClaude }, nextBackup) {
  const link = join(claudeForaDoOrca, "agents");
  const done = linkFolder(link, agentesDoClaude, nextBackup(link));
  return done ? [done] : [];
}
