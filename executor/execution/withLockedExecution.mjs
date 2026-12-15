// Runs a step holding the execution's lock by hand, from start to end, and always releases it. A failure to release the lock becomes a warning:
// it never changes the result nor the error of the step.
import path from "node:path";
import { ExecutionError } from "./executionError.mjs";
import { lockExecution } from "./lockExecution.mjs";

/**
 * @template T
 * @param {string} executionFolder
 * @param {() => Promise<T>} step
 * @param {(line: string) => void} [warn]
 * @returns {Promise<T>}
 * @throws {import("./executionError.mjs").ExecutionError} the execution folder does not exist, or another live process holds the lock
 */
export async function withLockedExecution(executionFolder, step, warn = () => {}) {
  let lock;
  try {
    lock = await lockExecution(executionFolder);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    throw new ExecutionError(`execution ${path.basename(executionFolder)} does not exist in ${path.dirname(executionFolder)}`, { cause: error });
  }
  try {
    return await step();
  } finally {
    try {
      await lock.liberar();
    } catch (error) {
      warn(`Warning: could not release the lock of the execution at ${executionFolder} (${error.message}); delete execucao.trava by hand if no execution is running.`);
    }
  }
}
