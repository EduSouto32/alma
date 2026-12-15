// Reads agy's stdout (--output-format json): the structured_output in the schema format. Pure function.
import { AdapterTimeoutError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { invalidResponseReason } from "../shared/responseSchema.mjs";

/**
 * @param {{ code: number | null, stdout: string, timedOut: boolean }} output
 * @param {{ logFile: string, timeoutMs: number }} context
 * @returns {{ status: string, summary: string, pending: string }}
 */
export function parseOutput(output, { logFile, timeoutMs }) {
  if (output.timedOut) throw new AdapterTimeoutError("agy", timeoutMs, logFile);
  if (output.code !== 0) throw new AdapterOutputError("agy", output.code, logFile);

  let document;
  try {
    document = JSON.parse(output.stdout);
  } catch (error) {
    throw new AdapterResponseError("agy", `stdout is not JSON (${error.message})`, logFile);
  }
  const response = document?.structured_output;
  const reason = invalidResponseReason(response);
  if (reason) throw new AdapterResponseError("agy", reason, logFile);
  return { status: response.status, summary: response.summary, pending: response.pending };
}
