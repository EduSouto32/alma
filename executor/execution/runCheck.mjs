// Runs the plan's check command in a folder, through the shell (the command is text, like "npm test"), with the whole output
// in a log and a deadline that kills the process tree. The log is a file (no pipe), so the exit is enough to finish.
import { spawn } from "node:child_process";
import { closeSync, openSync, writeSync } from "node:fs";
import { killTree } from "../adapters/shared/killTree.mjs";

export const CHECK_TIMEOUT_MS = 600_000;
export const CHECK_SHUTDOWN_TIMEOUT_MS = 5_000;
const IS_WINDOWS = process.platform === "win32";

/**
 * Once the deadline passes (or the signal aborts) the tree is killed, and it only resolves with the exit and the answer of `matar`; if they do not
 * come within prazoDeEncerramentoEmMs, it resolves anyway.
 * @param {{ comando: string, cwd: string, log: string, prazoEmMs?: number, sinal?: AbortSignal,
 *           prazoDeEncerramentoEmMs?: number, iniciar?: typeof spawn, matar?: typeof killTree }} dados
 * @returns {Promise<{ codigo: number | null, prazoEsgotado: boolean, abortado: boolean }>}
 *   never rejects for a code, deadline or abort; rejects if the process never started
 */
export function runCheck({
  comando, cwd, log, prazoEmMs = CHECK_TIMEOUT_MS, sinal,
  prazoDeEncerramentoEmMs = CHECK_SHUTDOWN_TIMEOUT_MS, iniciar = spawn, matar = killTree,
}) {
  return new Promise((resolve, reject) => {
    if (sinal?.aborted) {
      resolve({ codigo: null, prazoEsgotado: false, abortado: true });
      return;
    }
    const file = openSync(log, "w");
    let closed = false;
    let prazoEsgotado = false;
    let abortado = false;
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
      sinal?.removeEventListener("abort", onAbort);
      closeSync(file);
      action();
    };
    const killTheTree = () => {
      kill ??= Promise.resolve(matar(child));
      shutdownTimer ??= setTimeout(
        () => finish(() => resolve({ codigo: exitCode, prazoEsgotado, abortado })),
        prazoDeEncerramentoEmMs,
      );
    };
    function onAbort() {
      abortado = true;
      killTheTree();
    }

    try {
      writeSync(file, `$ ${comando}\n`);
      child = iniciar(comando, {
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
      prazoEsgotado = true;
      killTheTree();
    }, prazoEmMs);
    sinal?.addEventListener("abort", onAbort, { once: true });
    child.on("error", (error) => finish(() => reject(error)));
    child.on("exit", async (codigo) => {
      exitCode = codigo;
      if (kill) await kill;
      finish(() => resolve({ codigo, prazoEsgotado, abortado }));
    });
  });
}
