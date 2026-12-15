// Runs git in the owner's tree, with their identity and hooks, without a shell: the whole output goes to a log.
// Past the deadline, or once the signal aborts, the process tree is killed and only returns after the death is confirmed:
// `confirmedDead: false` means git or a hook may still be alive writing to the tree.
import { spawn } from "node:child_process";
import { closeSync, openSync, writeSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { killTree } from "../adapters/shared/killTree.mjs";
import { gitEnvironment, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";

export const SHUTDOWN_TIMEOUT_MS = 5_000;
const IS_WINDOWS = process.platform === "win32";

/**
 * @param {string[]} args
 * @param {{ cwd: string, log: string, timeoutMs?: number, signal?: AbortSignal, killProcess?: typeof killTree, shutdownTimeoutMs?: number }} options
 * @returns {Promise<{ code: number | null, timedOut: boolean, aborted: boolean, confirmedDead: boolean }>} rejects only when git was never born
 */
export async function runOwnerGit(args, {
  cwd, log, timeoutMs = LONG_TIMEOUT_MS, signal, killProcess = killTree, shutdownTimeoutMs = SHUTDOWN_TIMEOUT_MS,
}) {
  if (signal?.aborted) return { code: null, timedOut: false, aborted: true, confirmedDead: true };
  await mkdir(path.dirname(log), { recursive: true });
  const logFile = openSync(log, "w");
  return new Promise((resolve, reject) => {
    let concluded = false;
    let timedOut = false;
    let aborted = false;
    let exited = false;
    let exitCode = null;
    let onExit = () => {};
    let timer = null;
    let child;

    const conclude = (action) => {
      if (concluded) return;
      concluded = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      closeSync(logFile);
      action();
    };
    const result = (confirmedDead) => ({ code: exitCode, timedOut, aborted, confirmedDead });
    let killing = false;
    async function shutDown() {
      if (exited || killing) return;
      killing = true;
      let confirmed = false;
      try {
        confirmed = (await killProcess(child)) === true;
      } catch {
        confirmed = false;
      }
      if (confirmed && !exited) {
        // Tree dead: git's "exit" is a matter of moments; if it does not come, nothing can be guaranteed.
        await new Promise((ready) => {
          onExit = ready;
          setTimeout(ready, shutdownTimeoutMs).unref();
        });
      }
      conclude(() => resolve(result(confirmed && exited)));
    }
    function onAbort() {
      aborted = true;
      shutDown();
    }

    try {
      writeSync(logFile, `$ git ${args.join(" ")}\n`);
      child = spawn("git", args, {
        cwd,
        env: gitEnvironment({ withOwnerIdentity: true }),
        detached: !IS_WINDOWS,
        stdio: ["ignore", logFile, logFile],
        windowsHide: true,
      });
    } catch (error) {
      conclude(() => reject(error));
      return;
    }
    timer = setTimeout(() => {
      timedOut = true;
      shutDown();
    }, timeoutMs);
    signal?.addEventListener("abort", onAbort, { once: true });
    child.on("error", (error) => conclude(() => reject(error)));
    child.on("exit", (code) => {
      exited = true;
      exitCode = code;
      onExit();
      if (!killing) conclude(() => resolve(result(true)));
    });
  });
}
