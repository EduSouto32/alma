// In read mode the CLI mode does not prevent writes: if the run failed, what changed without being asked goes in the error.
// If reading the status also fails, that goes in the message, without hiding the original error.
import { AdapterError } from "./adapterErrors.mjs";

/** @param {unknown} error @param {() => Promise<string[]>} changed @returns {Promise<void>} */
export async function attachUnrequestedFiles(error, changed) {
  if (!(error instanceof AdapterError)) return;
  try {
    error.unrequestedFiles = await changed();
  } catch (statusError) {
    error.message += `; and reading the git status after the run also failed: ${statusError.message}`;
  }
}
