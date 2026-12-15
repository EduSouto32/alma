// Every file write in soul-agents goes through here: it never leaves a file half-written.
import { renameSync, rmSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";

/**
 * Writes to a temporary file next to it and only then replaces the final one. If the process falls in the middle, the old file
 * stays whole (a settings.json cut in half breaks the Claude account). On failure, the temporary file is deleted and the error rises.
 */
export function writeFile(path, text) {
  const temporary = `${path}.soul-agents-${process.pid}-${randomBytes(4).toString("hex")}.tmp`;
  try {
    writeFileSync(temporary, text, "utf8");
    renameSync(temporary, path);
  } catch (error) {
    rmSync(temporary, { force: true });
    throw error;
  }
}
