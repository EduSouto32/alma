// Writes a JSON of the execution to <folder>/<fileName> atomically (temporary in the same folder with fsync + rename).
// The caller serializes the writes (one writer per execution).

import { randomBytes } from "node:crypto";
import { mkdir, open, rename, rm } from "node:fs/promises";
import path from "node:path";
import { setTimeout as waitDefault } from "node:timers/promises";
import { ExecutionError } from "./executionError.mjs";

const MAX_RENAME_ATTEMPTS = 5;
const RENAME_WAIT_MS = 20;
const TRANSIENT_RENAME_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);

const DEFAULT_FS = Object.freeze({
  mkdir,
  open,
  rename,
  rm,
  esperar: waitDefault,
});

/**
 * @typedef {{
 *   mkdir?: typeof mkdir,
 *   open?: typeof open,
 *   rename?: typeof rename,
 *   rm?: typeof rm,
 *   esperar?: (ms: number) => Promise<void>,
 * }} OperacoesDeFs
 */

/**
 * Writes the object to `<folder>/<fileName>` with fsync on the temporary file and an atomic swap by rename; on failure, removes the temporary file.
 * @param {string} folder
 * @param {string} fileName name of the final file inside the folder
 * @param {string} label what is being written ("record", "plan"), for the error message
 * @param {object} object
 * @param {OperacoesDeFs} [fs]
 * @returns {Promise<string>} final path written
 */
export async function writeJsonAtomic(folder, fileName, label, object, fs = {}) {
  if (typeof folder !== "string" || folder.trim() === "") {
    throw new ExecutionError("invalid folder: provide the path of the execution folder");
  }
  if (typeof object !== "object" || object === null || Array.isArray(object)) {
    throw new ExecutionError(`invalid ${label}: provide an object of the execution's ${label}`);
  }

  const operations = { ...DEFAULT_FS, ...fs };
  const content = `${JSON.stringify(object, null, 2)}\n`;
  await operations.mkdir(folder, { recursive: true });

  const destination = path.join(folder, fileName);
  const temporary = path.join(folder, `.${fileName}.${process.pid}-${randomBytes(4).toString("hex")}.tmp`);

  try {
    await writeWithFsync(temporary, content, operations.open);
    await renameWithRetries(temporary, destination, operations.rename, operations.esperar);
  } catch (error) {
    try {
      await operations.rm(temporary, { force: true });
    } catch {
      // Does not hide the original error of the write or the rename.
    }
    throw error;
  }

  return destination;
}

async function writeWithFsync(temporary, content, openFile) {
  const handle = await openFile(temporary, "w");
  let writeError = null;
  try {
    await handle.writeFile(content, "utf8");
    await handle.sync();
  } catch (error) {
    writeError = error;
    throw error;
  } finally {
    try {
      await handle.close();
    } catch (closeError) {
      if (!writeError) throw closeError;
    }
  }
}

async function renameWithRetries(temporary, destination, renameFile, wait) {
  for (let attempt = 1; attempt <= MAX_RENAME_ATTEMPTS; attempt++) {
    try {
      await renameFile(temporary, destination);
      return;
    } catch (error) {
      const transient = TRANSIENT_RENAME_CODES.has(error?.code);
      if (!transient || attempt === MAX_RENAME_ATTEMPTS) throw error;
      await wait(RENAME_WAIT_MS * attempt);
    }
  }
}
