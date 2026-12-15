// Runs git in the owner's tree, with their identity and hooks, without a shell: the whole output goes to a log.
// Past the deadline, or once the signal aborts, the process tree is killed and only returns after the death is confirmed:
// `mortoConfirmado: false` means git or a hook may still be alive writing to the tree.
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
 * @param {{ cwd: string, log: string, prazoEmMs?: number, sinal?: AbortSignal, matar?: typeof killTree, prazoDeEncerramentoEmMs?: number }} opcoes
 * @returns {Promise<{ codigo: number | null, prazoEsgotado: boolean, abortado: boolean, mortoConfirmado: boolean }>} rejects only when git was never born
 */
export async function runOwnerGit(args, {
  cwd, log, prazoEmMs = LONG_TIMEOUT_MS, sinal, matar = killTree, prazoDeEncerramentoEmMs = SHUTDOWN_TIMEOUT_MS,
}) {
  if (sinal?.aborted) return { codigo: null, prazoEsgotado: false, abortado: true, mortoConfirmado: true };
  await mkdir(path.dirname(log), { recursive: true });
  const logFile = openSync(log, "w");
  return new Promise((resolve, reject) => {
    let concluded = false;
    let prazoEsgotado = false;
    let abortado = false;
    let exited = false;
    let exitCode = null;
    let onExit = () => {};
    let timer = null;
    let child;

    const conclude = (action) => {
      if (concluded) return;
      concluded = true;
      clearTimeout(timer);
      sinal?.removeEventListener("abort", onAbort);
      closeSync(logFile);
      action();
    };
    const result = (mortoConfirmado) => ({ codigo: exitCode, prazoEsgotado, abortado, mortoConfirmado });
    let killing = false;
    async function shutDown() {
      if (exited || killing) return;
      killing = true;
      let confirmed = false;
      try {
        confirmed = (await matar(child)) === true;
      } catch {
        confirmed = false;
      }
      if (confirmed && !exited) {
        // Tree dead: git's "exit" is a matter of moments; if it does not come, nothing can be guaranteed.
        await new Promise((ready) => {
          onExit = ready;
          setTimeout(ready, prazoDeEncerramentoEmMs).unref();
        });
      }
      conclude(() => resolve(result(confirmed && exited)));
    }
    function onAbort() {
      abortado = true;
      shutDown();
    }

    try {
      writeSync(logFile, `$ git ${args.join(" ")}\n`);
      child = spawn("git", args, {
        cwd,
        env: gitEnvironment({ comIdentidadeDoDono: true }),
        detached: !IS_WINDOWS,
        stdio: ["ignore", logFile, logFile],
        windowsHide: true,
      });
    } catch (error) {
      conclude(() => reject(error));
      return;
    }
    timer = setTimeout(() => {
      prazoEsgotado = true;
      shutDown();
    }, prazoEmMs);
    sinal?.addEventListener("abort", onAbort, { once: true });
    child.on("error", (error) => conclude(() => reject(error)));
    child.on("exit", (code) => {
      exited = true;
      exitCode = code;
      onExit();
      if (!killing) conclude(() => resolve(result(true)));
    });
  });
}
