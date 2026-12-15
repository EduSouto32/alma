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
 * @param {{ codigo: number | null, stdout: string, prazoEsgotado: boolean }} output
 * @param {{ registro: string, prazoEmMs: number }} context
 * @returns {{ status: string, resumo: string, pendente: string }}
 */
export function parseOutput(output, { registro, prazoEmMs }) {
  if (output.prazoEsgotado) throw new AdapterTimeoutError("opencode", prazoEmMs, registro);
  if (output.codigo !== 0) throw new AdapterOutputError("opencode", output.codigo, registro);

  let lastText = null;
  for (const line of output.stdout.split(/\r?\n/)) {
    const clean = line.trim();
    if (!clean) continue;
    let event;
    try {
      event = JSON.parse(clean);
    } catch (error) {
      throw new AdapterResponseError("opencode", `the output has a line that is not JSON (${error.message})`, registro);
    }
    if (event !== null && typeof event === "object" && event.type === "text") {
      lastText = typeof event.part?.text === "string" ? event.part.text : null;
    }
  }

  if (lastText === null || lastText.trim() === "") {
    throw new AdapterResponseError("opencode", "the output had no response text", registro);
  }

  let response;
  try {
    response = JSON.parse(removeFence(lastText));
  } catch (error) {
    throw new AdapterResponseError("opencode", `the response text is not JSON (${error.message})`, registro);
  }
  const reason = invalidResponseReason(response);
  if (reason) throw new AdapterResponseError("opencode", reason, registro);
  return { status: response.status, resumo: response.resumo, pendente: response.pendente };
}
