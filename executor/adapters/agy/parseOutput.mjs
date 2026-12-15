// Reads agy's stdout (--output-format json): the structured_output in the schema format. Pure function.
import { AdapterTimeoutError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { invalidResponseReason } from "../shared/responseSchema.mjs";

/**
 * @param {{ codigo: number | null, stdout: string, prazoEsgotado: boolean }} output
 * @param {{ registro: string, prazoEmMs: number }} context
 * @returns {{ status: string, resumo: string, pendente: string }}
 */
export function parseOutput(output, { registro, prazoEmMs }) {
  if (output.prazoEsgotado) throw new AdapterTimeoutError("agy", prazoEmMs, registro);
  if (output.codigo !== 0) throw new AdapterOutputError("agy", output.codigo, registro);

  let document;
  try {
    document = JSON.parse(output.stdout);
  } catch (error) {
    throw new AdapterResponseError("agy", `stdout is not JSON (${error.message})`, registro);
  }
  const response = document?.structured_output;
  const reason = invalidResponseReason(response);
  if (reason) throw new AdapterResponseError("agy", reason, registro);
  return { status: response.status, resumo: response.resumo, pendente: response.pendente };
}
