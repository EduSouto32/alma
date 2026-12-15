// Moves a file or folder from the name an older version used to the current one, once.
// It never overwrites: when both exist, it touches nothing and says what the person must do.
import { existsSync, renameSync } from "node:fs";

/**
 * @param {string} legacy the old path  @param {string} current the current path
 * @returns {string | null} what was renamed or what needs the person; null when there is nothing to do
 */
export function renameLegacy(legacy, current) {
  if (!existsSync(legacy)) return null;
  if (existsSync(current)) return `${legacy} and ${current} both exist: move what is still needed from ${legacy} into ${current}, then delete ${legacy}`;
  renameSync(legacy, current);
  return `renamed ${legacy} to ${current}`;
}
