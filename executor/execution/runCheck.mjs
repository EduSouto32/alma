// Runs the plan's check command in a folder, through the shell (the command is text, like "npm test"), with the whole output
// in a log and a deadline that kills the process tree. The log is a file (no pipe), so the exit is enough to finish.
import { spawn } from "node:child_process";
import { closeSync, openSync, writeSync } from "node:fs";
import { killTree } from "../adapters/shared/killTree.mjs";

export const CHECK_TIMEOUT_MS = 600_000;
export const CHECK_SHUTDOWN_TIMEOUT_MS = 5_000;
const IS_WINDOWS = process.platform === "win32";

/**
 * Once the deadline passes (or the signal aborts) the tree is killed, and it only resolves with the exit and the answer of `killProcess`; if they do not
 * come within shutdownTimeoutMs, it resolves anyway.
 * @param {{ command: string, cwd: string, log: string, timeoutMs?: number, signal?: AbortSignal,
 *           shutdownTimeoutMs?: number, start?: typeof spawn, killProcess?: typeof killTree }} data
 * @returns {Promise<{ code: number | null, timedOut: boolean, aborted: boolean }>}
 *   never rejects for a code, deadline or abort; rejects if the process never started
 */
export function runCheck({
  command, cwd, log, timeoutMs = CHECK_TIMEOUT_MS, signal,
  shutdownTimeoutMs = CHECK_SHUTDOWN_TIMEOUT_MS, start = spawn, killProcess = killTree,
}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      resolve({ code: null, timedOut: false, aborted: true });
      return;
    }
    const file = openSync(log, "w");
    let closed = false;
    let timedOut = false;
    let aborted = false;
    let deadlineTimer = null;
    let shutdownTimer = null;
    let child = null;
    let kill = null;
    let exitCode = null;

    // Single exit: closes the log and resolves (or rejects) only once, whichever event comes first.
    const finish = (action) => {
      if (closed) return;
      closed = true;
      clearTimeout(deadlineTimer);
      clearTimeout(shutdownTimer);
      signal?.removeEventListener("abort", onAbort);
      closeSync(file);
      action();
    };
    const killTheTree = () => {
      kill ??= Promise.resolve(killProcess(child));
      shutdownTimer ??= setTimeout(
        () => finish(() => resolve({ code: exitCode, timedOut, aborted })),
        shutdownTimeoutMs,
      );
    };
    function onAbort() {
      aborted = true;
      killTheTree();
    }

    try {
      writeSync(file, `$ ${command}\n`);
      child = start(command, {
        cwd,
        shell: true,
        detached: !IS_WINDOWS, // own group, to kill the tree
        stdio: ["ignore", file, file],
        windowsHide: true,
      });
    } catch (error) {
      finish(() => reject(error));
      return;
    }
    deadlineTimer = setTimeout(() => {
      timedOut = true;
      killTheTree();
    }, timeoutMs);
    signal?.addEventListener("abort", onAbort, { once: true });
    child.on("error", (error) => finish(() => reject(error)));
    child.on("exit", async (code) => {
      exitCode = code;
      if (kill) await kill;
      finish(() => resolve({ code, timedOut, aborted }));
    });
  });
}
