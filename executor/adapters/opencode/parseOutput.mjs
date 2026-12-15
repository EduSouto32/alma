// Reads OpenCode's stdout (--format json, one JSON line per event): reads the part.text of the last
// type "text" event (accepting JSON inside a ``` fence), validates it with invalidResponseReason and returns the response. Pure function.
import { AdapterTimeoutError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { invalidResponseReason } from "../shared/responseSchema.mjs";

function removeFence(text) {
  const clean = text.trim();
  const matched = /^```[^\r\n]*\r?\n([\s\S]*)\r?\n[ \t]*```$/.exec(clean);
  return matched ? matched[1].trim() : clean;
}

/**
 * @param {{ code: number | null, stdout: string, timedOut: boolean }} output
 * @param {{ logFile: string, timeoutMs: number }} context
 * @returns {{ status: string, summary: string, pending: string }}
 */
export function parseOutput(output, { logFile, timeoutMs }) {
  if (output.timedOut) throw new AdapterTimeoutError("opencode", timeoutMs, logFile);
  if (output.code !== 0) throw new AdapterOutputError("opencode", output.code, logFile);

  let lastText = null;
  for (const line of output.stdout.split(/\r?\n/)) {
    const clean = line.trim();
    if (!clean) continue;
    let event;
    try {
      event = JSON.parse(clean);
    } catch (error) {
      throw new AdapterResponseError("opencode", `the output has a line that is not JSON (${error.message})`, logFile);
    }
    if (event !== null && typeof event === "object" && event.type === "text") {
      lastText = typeof event.part?.text === "string" ? event.part.text : null;
    }
  }

  if (lastText === null || lastText.trim() === "") {
    throw new AdapterResponseError("opencode", "the output had no response text", logFile);
  }

  let response;
  try {
    response = JSON.parse(removeFence(lastText));
  } catch (error) {
    throw new AdapterResponseError("opencode", `the response text is not JSON (${error.message})`, logFile);
  }
  const reason = invalidResponseReason(response);
  if (reason) throw new AdapterResponseError("opencode", reason, logFile);
  return { status: response.status, summary: response.summary, pending: response.pending };
}
