// One session at a time touches the shared memory: whoever takes the lock does the work, the others skip silently.
import { mkdirSync, rmSync, statSync } from "node:fs";

const VALIDITY_MS = 2 * 60 * 1000;

/**
 * Tries to take the lock (`mkdir` is atomic). A lock older than the validity is from a session that fell: it is taken over.
 * @param {string} path  @param {Date} now  @param {number} validityMs
 * @returns {{ release: () => void } | null} null when another session holds the lock
 */
export function acquireLock(path, now, validityMs = VALIDITY_MS) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      mkdirSync(path);
      return { release: () => rmSync(path, { recursive: true, force: true }) };
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    try {
      if (now.getTime() - statSync(path).mtimeMs <= validityMs) return null;
    } catch (error) {
      if (error.code !== "ENOENT") throw error; // it was released just now: try to take it again
      continue;
    }
    rmSync(path, { recursive: true, force: true });
  }
  return null;
}
