// How each Claude account's CLAUDE.md imports the soul-agents standard. Pure functions.
import { relative, sep } from "node:path";

/** The import line: through the `~` shortcut when soul-agents lives in the user's folder, otherwise through the full path. */
export function importLineOf(source, home) {
  const insideHome = relative(home, source);
  const path = insideHome.startsWith("..") || insideHome === source ? source : `~/${insideHome}`;
  return `@${path.split(sep).join("/")}`;
}

// An old import of the standard, from before soul-agents (`@~/.claude/CLAUDE.md`) or from another soul-agents folder.
const OLD_IMPORT = /^@\S*(?:\.claude|soulAgents)\/CLAUDE\.md[ \t]*$/m;

/** Does the CLAUDE.md already import the standard (from this soul-agents folder or an old one)? */
export function alreadyImportsStandard(text, importLine) {
  return text.split(/\r?\n/).some((line) => line.trim() === importLine) || OLD_IMPORT.test(text);
}

/**
 * The CLAUDE.md of an account with the import of the standard: replaces an old import or adds one at the top,
 * without touching the rest (what the person wrote only for that account stays).
 * @param {string | null} current  @returns {{ texto: string, mudou: boolean }}
 */
export function withImportLine(current, importLine) {
  const text = current ?? "";
  if (text.split(/\r?\n/).some((line) => line.trim() === importLine)) return { texto: text, mudou: false };
  if (OLD_IMPORT.test(text)) return { texto: text.replace(OLD_IMPORT, importLine), mudou: true };
  return { texto: text ? `${importLine}\n\n${text}` : `${importLine}\n`, mudou: true };
}
