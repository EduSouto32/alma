// Guarantees one process per execution: <executionFolder>/execucao.trava, created with "wx" and owned by a token.
// The pid only means something on the same machine: a folder shared over the network, WSL or a container is not protected.
import { randomUUID } from "node:crypto";
import { link, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { ExecutionError } from "./executionError.mjs";

export const LOCK_FILE = "execucao.trava";

/** @param {number} pid */
export function processIsAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

/** @returns {{ pid: number, token: string } | null} null when empty, unreadable or outside the format */
function readOwner(text) {
  try {
    const owner = JSON.parse(text);
    return Number.isInteger(owner?.pid) && owner.pid > 0 && typeof owner?.token === "string" && owner.token ? owner : null;
  } catch {
    return null;
  }
}

async function readTextOrNull(filePath) {
  try {
    return await readFile(filePath, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

async function removeIfExists(filePath) {
  try {
    await unlink(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

/**
 * @param {string} executionFolder
 * @param {{ processoVivo?: (pid: number) => boolean, agora?: () => Date, pid?: number }} [opcoes]
 * @returns {Promise<{ liberar: () => Promise<void> }>}
 * @throws {ExecutionError} when another live process holds the lock, or it is unreadable or was contested
 */
export async function lockExecution(executionFolder, { processoVivo = processIsAlive, agora = () => new Date(), pid = process.pid } = {}) {
  const lockPath = path.join(executionFolder, LOCK_FILE);
  const token = randomUUID();
  const content = JSON.stringify({ pid, instante: agora().toISOString(), token });

  async function create() {
    try {
      await writeFile(lockPath, content, { flag: "wx" });
    } catch (error) {
      if (error.code === "EEXIST") return false;
      // On Windows, a lock that another process has just removed still gives EPERM while someone reads it.
      if (error.code === "EPERM") throw new ExecutionError(`Could not create the lock at ${lockPath} (${error.message}). Try again.`, { cause: error });
      throw error;
    }
    return true;
  }

  /** Reads the lock and returns the text read if the owner is dead; refuses if it is alive or unreadable; null if it is gone. */
  async function readIfDead() {
    const read = await readTextOrNull(lockPath);
    if (read === null) return null;
    const owner = readOwner(read);
    if (!owner) {
      throw new ExecutionError(`Lock unreadable or empty at ${lockPath} (another process may be writing it right now). If no execution is running, delete the file.`);
    }
    if (processoVivo(owner.pid)) {
      throw new ExecutionError(`The execution is already running in process ${owner.pid} (lock at ${lockPath}). If that process is not the executor, delete the file.`);
    }
    return read;
  }

  // Taking is serialized by a guard file: without it, a loser that renames another's new lock opens a window in which a third
  // party creates its own, and the two end up as owners.
  async function takeIfDead() {
    if ((await readIfDead()) === null) return false; // gone: the next wx decides
    const guard = `${lockPath}.tomada`;
    try {
      await writeFile(guard, String(pid), { flag: "wx" });
    } catch (error) {
      if (error.code === "EEXIST") throw new ExecutionError(`Another process is taking the lock at ${lockPath} right now (guard at ${guard}; if no process is taking it, delete it).`);
      throw error;
    }
    try {
      const read = await readIfDead();
      if (read === null) return false;
      const setAside = `${lockPath}.${token}.morta`;
      try {
        await rename(lockPath, setAside);
      } catch (error) {
        if (error.code === "ENOENT") throw new ExecutionError(`Another process took the lock at ${lockPath} at the same time.`);
        throw error;
      }
      if ((await readTextOrNull(setAside)) !== read) {
        await restoreWithoutOverwriting(setAside, lockPath);
        throw new ExecutionError(`Another process took the lock at ${lockPath} at the same time.`);
      }
      await unlink(setAside);
      if (!(await create())) throw new ExecutionError(`Another process took the lock at ${lockPath} at the same time.`);
      return true;
    } finally {
      await removeIfExists(guard);
    }
  }

  if (!(await create())) {
    // Inside the taking the file disappears and reappears; whoever holds the guard is the one who creates the new one.
    const createdWhileTaking = await takeIfDead();
    if (!createdWhileTaking && !(await create())) throw new ExecutionError(`Another process took the lock at ${lockPath} at the same time.`);
  }

  return {
    async liberar() {
      const current = readOwner((await readTextOrNull(lockPath)) ?? "");
      if (current?.token === token) await removeIfExists(lockPath);
    },
  };
}

/** Puts the file back in place only if the place is free (link fails with EEXIST), and removes the set-aside copy. */
async function restoreWithoutOverwriting(setAside, lockPath) {
  try {
    await link(setAside, lockPath);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  await unlink(setAside);
}
