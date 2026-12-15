// Reads claude's stdout (--output-format json). Returns the structured_output as it came: whoever calls it validates it
// against its schema. Pure function.
import { AdapterTimeoutError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { ClaudeFailureError } from "./claudeErrors.mjs";

function readDocument(stdout) {
  try {
    const document = JSON.parse(stdout);
    return document !== null && typeof document === "object" && !Array.isArray(document) ? document : null;
  } catch {
    return null;
  }
}

/**
 * @param {{ codigo: number | null, stdout: string, prazoEsgotado: boolean }} output
 * @param {{ registro: string, prazoEmMs: number }} context
 * @returns {{ structuredOutput: object, permissionDenials: object[], custoEmUsd: number | null }}
 */
export function parseClaudeOutput(output, { registro, prazoEmMs }) {
  if (output.prazoEsgotado) throw new AdapterTimeoutError("claude", prazoEmMs, registro);
  const document = readDocument(output.stdout);
  if (document?.is_error === true) throw new ClaudeFailureError(String(document.subtype ?? "no subtype"), registro);
  if (output.codigo !== 0) throw new AdapterOutputError("claude", output.codigo, registro);
  if (document === null) throw new AdapterResponseError("claude", "stdout is not a JSON object", registro);

  const response = document.structured_output;
  if (response === null || typeof response !== "object" || Array.isArray(response)) {
    throw new AdapterResponseError("claude", "structured_output is missing", registro);
  }
  return {
    structuredOutput: response,
    permissionDenials: Array.isArray(document.permission_denials) ? document.permission_denials : [],
    custoEmUsd: typeof document.total_cost_usd === "number" ? document.total_cost_usd : null,
  };
}
