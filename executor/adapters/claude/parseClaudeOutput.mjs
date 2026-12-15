// Interpreta o stdout do claude (--output-format json). Devolve o structured_output como veio: quem chama o valida
// contra o esquema dele. Função pura.
import { AdapterTimeoutError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { ClaudeFailureError } from "./claudeErrors.mjs";

function lerDocumento(stdout) {
  try {
    const documento = JSON.parse(stdout);
    return documento !== null && typeof documento === "object" && !Array.isArray(documento) ? documento : null;
  } catch {
    return null;
  }
}

/**
 * @param {{ codigo: number | null, stdout: string, prazoEsgotado: boolean }} saida
 * @param {{ registro: string, prazoEmMs: number }} contexto
 * @returns {{ structuredOutput: object, permissionDenials: object[], custoEmUsd: number | null }}
 */
export function parseClaudeOutput(saida, { registro, prazoEmMs }) {
  if (saida.prazoEsgotado) throw new AdapterTimeoutError("claude", prazoEmMs, registro);
  const documento = lerDocumento(saida.stdout);
  if (documento?.is_error === true) throw new ClaudeFailureError(String(documento.subtype ?? "sem subtype"), registro);
  if (saida.codigo !== 0) throw new AdapterOutputError("claude", saida.codigo, registro);
  if (documento === null) throw new AdapterResponseError("claude", "o stdout não é um objeto JSON", registro);

  const resposta = documento.structured_output;
  if (resposta === null || typeof resposta !== "object" || Array.isArray(resposta)) {
    throw new AdapterResponseError("claude", "falta o structured_output", registro);
  }
  return {
    structuredOutput: resposta,
    permissionDenials: Array.isArray(documento.permission_denials) ? documento.permission_denials : [],
    custoEmUsd: typeof documento.total_cost_usd === "number" ? documento.total_cost_usd : null,
  };
}
