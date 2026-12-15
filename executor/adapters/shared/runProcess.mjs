// Runs a process without a shell, with stdin closed (or with the text of `entrada`, which is written and closed), with the full output written to the log and a deadline that kills the tree.
// It is the default process runner; the tests inject another one in its place.
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { killTree } from "./killTree.mjs";

const IS_WINDOWS = process.platform === "win32";
export const SHUTDOWN_TIMEOUT_MS = 5_000;
export const STDOUT_CHAR_CAP = 16 * 1024 * 1024;

// Opening the log is asynchronous: rejecting before "close" lets the caller delete the folder while it is still in progress,
// and the stream error, with no listener, becomes an uncaughtException. The error that surfaces is always the one that caused the failure.
function rejectWithClosedLog(file, error, reject) {
  file.on("error", () => {});
  if (file.closed) {
    reject(error);
    return;
  }
  file.once("close", () => reject(error));
  file.destroy();
}

/**
 * @typedef {{ codigo: number | null, stdout: string, prazoEsgotado: boolean }} SaidaDoProcesso
 * stdout in memory stops at the cap (the log on disk keeps everything); when cut, it is no longer JSON and becomes a response error.
 * After the kill, the promise only resolves with the response of `matar` (the whole tree, not just the child), so no one touches the folder while a grandchild
 * is still writing. If it or the end of the streams do not come within SHUTDOWN_TIMEOUT_MS, the streams are destroyed and the promise resolves anyway.
 * The signal, when aborted, kills the tree as the deadline does (without prazoEsgotado); an already aborted signal does not even start the process (codigo null).
 * `entrada`, when given, goes to stdin and closes it; if the process exits without reading everything (EPIPE, or EOF on Windows), that is not a failure: the code and the output say what happened.
 * `ambiente`, when given, replaces the child process environment; without it, it inherits the current environment.
 * `aoLerStderr`, when given, receives each chunk of stderr as it arrives: it serves whoever needs to give up (through `sinal`) before the deadline.
 * @param {{ comando: string, argumentos: string[], cwd: string, prazoEmMs: number, registro: string, entrada?: string, ambiente?: NodeJS.ProcessEnv, aoLerStderr?: (chunk: string) => void, sinal?: AbortSignal, tetoDoStdout?: number, prazoDeEncerramentoEmMs?: number, iniciar?: typeof spawn, matar?: typeof killTree }} request
 * `iniciar` and `matar` are injectable for tests.
 * @returns {Promise<SaidaDoProcesso>} never rejects for code or deadline; rejects if the process could not start or the log could not be written
 */
export function runProcess({
  comando, argumentos, cwd, prazoEmMs, registro, entrada, ambiente, aoLerStderr, sinal,
  tetoDoStdout = STDOUT_CHAR_CAP, prazoDeEncerramentoEmMs = SHUTDOWN_TIMEOUT_MS,
  iniciar = spawn, matar = killTree,
}) {
  return new Promise((resolve, reject) => {
    if (sinal?.aborted) {
      resolve({ codigo: null, stdout: "", prazoEsgotado: false });
      return;
    }
    const file = createWriteStream(registro);
    let child;
    try {
      const options = {
        cwd,
        shell: false,
        detached: !IS_WINDOWS, // own group, to kill the tree
        stdio: [entrada === undefined ? "ignore" : "pipe", "pipe", "pipe"],
        windowsHide: true,
      };
      if (ambiente !== undefined) options.env = ambiente;
      child = iniciar(comando, argumentos, options);
    } catch (error) {
      rejectWithClosedLog(file, error, reject);
      return;
    }

    let stdout = "";
    let exited = false;
    let exitCode = null;
    let prazoEsgotado = false;
    let closed = false;
    let failure = null;
    let shutdownTimer = null;
    let death = null;

    const killProcessTree = () => {
      death ??= Promise.resolve(matar(child));
    };
    const finish = (codigo) => {
      if (closed) return;
      closed = true;
      clearTimeout(deadlineTimer);
      clearTimeout(shutdownTimer);
      sinal?.removeEventListener("abort", onAbort);
      if (failure) {
        rejectWithClosedLog(file, failure, reject);
      } else {
        file.end(() => (failure ? reject(failure) : resolve({ codigo, stdout, prazoEsgotado })));
      }
    };

    // After the kill, or after "exit" (a grandchild can hold stdout forever), the streams have a short deadline to
    // close; past it, they are destroyed and the promise resolves with the code kept at "exit" (null if it was killed).
    const armShutdown = () => {
      if (shutdownTimer) return;
      shutdownTimer = setTimeout(() => {
        child.stdout.destroy();
        child.stderr.destroy();
        finish(exited ? exitCode : null);
      }, prazoDeEncerramentoEmMs);
    };
    const onAbort = () => {
      if (exited) return;
      killProcessTree();
      armShutdown();
    };
    const deadlineTimer = setTimeout(() => {
      if (exited) return;
      prazoEsgotado = true;
      killProcessTree();
      armShutdown();
    }, prazoEmMs);

    if (entrada !== undefined) {
      child.stdin.on("error", (error) => {
        if (error.code !== "EPIPE" && error.code !== "EOF") {
          failure ??= error;
          if (!exited) killProcessTree(); // if it already exited, there is nothing to kill
        }
      });
      child.stdin.end(entrada);
    }

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      if (stdout.length < tetoDoStdout) stdout += chunk.slice(0, tetoDoStdout - stdout.length);
    });
    if (aoLerStderr) {
      child.stderr.setEncoding("utf8");
      child.stderr.on("data", aoLerStderr);
    }
    child.stdout.pipe(file, { end: false });
    child.stderr.pipe(file, { end: false });
    file.on("error", (error) => {
      failure ??= error;
      child.stdout.unpipe(file);
      child.stderr.unpipe(file);
      child.stderr.resume();
      killProcessTree();
    });
    child.on("error", (error) => {
      failure ??= error;
      finish(null); // the process never started: there is no "close" to wait for
    });
    child.on("exit", (code) => {
      exited = true;
      exitCode = code;
      clearTimeout(deadlineTimer);
      armShutdown();
    });
    // "close" only comes after stdout and stderr end, so the log already has everything.
    child.on("close", async (code) => {
      if (death) await death;
      finish(code);
    });
    sinal?.addEventListener("abort", onAbort, { once: true });
  });
}
