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
function exists(target, sendSignal) {
  try {
    sendSignal(target, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

async function waitUntilGone(target, { sendSignal, timeoutMs }) {
  const deadline = Date.now() + timeoutMs;
  while (exists(target, sendSignal)) {
    if (Date.now() >= deadline) return false;
    await wait(POLL_INTERVAL_IN_MS);
  }
  return true;
}

/** A taskkill that hits a process that has just exited returns an error (e.g. 255) even though it killed the rest: it tries again, and 128 (the root no longer exists) confirms. */
async function killOnWindows(child, { start, attempts }) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const code = await new Promise((resolve) => {
      const taskkill = start("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
      taskkill.on("error", () => resolve(null));
      taskkill.on("close", resolve);
    });
    if (code === 0 || code === 128) return true;
    if (attempt < attempts) await wait(WAIT_BETWEEN_TASKKILLS_IN_MS);
  }
  child.kill();
  return false;
}

/**
 * @param {import("node:child_process").ChildProcess} child
 * @param {{ platform?: string, start?: typeof spawn, sendSignal?: typeof process.kill, confirmationTimeoutMs?: number, taskkillAttempts?: number }} options injectable options for tests
 * @returns {Promise<boolean>} true when the death of the tree was confirmed
 */
export function killTree(child, {
  platform = process.platform, start = spawn, sendSignal = process.kill,
  confirmationTimeoutMs = CONFIRMATION_TIMEOUT_MS, taskkillAttempts = TASKKILL_ATTEMPTS,
} = {}) {
  if (child.pid === undefined) return Promise.resolve(true);
  if (platform === "win32") return killOnWindows(child, { start, attempts: taskkillAttempts });
  try {
    sendSignal(-child.pid, "SIGKILL");
  } catch {
    child.kill("SIGKILL"); // the group is already gone; only the process itself remains
    return waitUntilGone(child.pid, { sendSignal, timeoutMs: confirmationTimeoutMs });
  }
  return waitUntilGone(-child.pid, { sendSignal, timeoutMs: confirmationTimeoutMs });
}
