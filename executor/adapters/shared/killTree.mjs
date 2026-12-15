// Kills the process and its tree: taskkill /T /F on Windows, process group on the other systems.
// If taskkill fails (exit code other than 0 and 128, "process does not exist"), it falls back to killing the process itself.
// The kill leaves at once; the returned promise says whether the death was confirmed: true when taskkill finished well (Windows)
// or when the process group is gone (POSIX). It never rejects; false means "cannot guarantee it died".
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";

export const CONFIRMATION_TIMEOUT_MS = 5_000;
export const TASKKILL_ATTEMPTS = 3;
const POLL_INTERVAL_IN_MS = 25;
const WAIT_BETWEEN_TASKKILLS_IN_MS = 100;

/** `process.kill(target, 0)` does not kill: it only says whether the target still exists (EPERM means it exists but cannot be signaled). */
function exists(target, sinalizar) {
  try {
    sinalizar(target, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

async function waitUntilGone(target, { sinalizar, prazoEmMs }) {
  const deadline = Date.now() + prazoEmMs;
  while (exists(target, sinalizar)) {
    if (Date.now() >= deadline) return false;
    await wait(POLL_INTERVAL_IN_MS);
  }
  return true;
}

/** A taskkill that hits a process that has just exited returns an error (e.g. 255) even though it killed the rest: it tries again, and 128 (the root no longer exists) confirms. */
async function killOnWindows(child, { iniciar, tentativas }) {
  for (let attempt = 1; attempt <= tentativas; attempt++) {
    const code = await new Promise((resolve) => {
      const taskkill = iniciar("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
      taskkill.on("error", () => resolve(null));
      taskkill.on("close", resolve);
    });
    if (code === 0 || code === 128) return true;
    if (attempt < tentativas) await wait(WAIT_BETWEEN_TASKKILLS_IN_MS);
  }
  child.kill();
  return false;
}

/**
 * @param {import("node:child_process").ChildProcess} child
 * @param {{ plataforma?: string, iniciar?: typeof spawn, sinalizar?: typeof process.kill, prazoDeConfirmacaoEmMs?: number, tentativasDoTaskkill?: number }} options injectable options for tests
 * @returns {Promise<boolean>} true when the death of the tree was confirmed
 */
export function killTree(child, {
  plataforma = process.platform, iniciar = spawn, sinalizar = process.kill,
  prazoDeConfirmacaoEmMs = CONFIRMATION_TIMEOUT_MS, tentativasDoTaskkill = TASKKILL_ATTEMPTS,
} = {}) {
  if (child.pid === undefined) return Promise.resolve(true);
  if (plataforma === "win32") return killOnWindows(child, { iniciar, tentativas: tentativasDoTaskkill });
  try {
    sinalizar(-child.pid, "SIGKILL");
  } catch {
    child.kill("SIGKILL"); // the group is already gone; only the process itself remains
    return waitUntilGone(child.pid, { sinalizar, prazoEmMs: prazoDeConfirmacaoEmMs });
  }
  return waitUntilGone(-child.pid, { sinalizar, prazoEmMs: prazoDeConfirmacaoEmMs });
}
