// Interpreta o stdout do agy (--output-format json): o structured_output no formato do esquema. Função pura.
import { AdapterTimeoutError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { invalidResponseReason } from "../shared/responseSchema.mjs";

/**
 * @param {{ codigo: number | null, stdout: string, prazoEsgotado: boolean }} saida
 * @param {{ registro: string, prazoEmMs: number }} contexto
 * @returns {{ status: string, resumo: string, pendente: string }}
 */
export function parseOutput(saida, { registro, prazoEmMs }) {
  if (saida.prazoEsgotado) throw new AdapterTimeoutError("agy", prazoEmMs, registro);
  if (saida.codigo !== 0) throw new AdapterOutputError("agy", saida.codigo, registro);

  let documento;
  try {
    documento = JSON.parse(saida.stdout);
  } catch (erro) {
    throw new AdapterResponseError("agy", `o stdout não é JSON (${erro.message})`, registro);
  }
  const resposta = documento?.structured_output;
  const motivo = invalidResponseReason(resposta);
  if (motivo) throw new AdapterResponseError("agy", motivo, registro);
  return { status: resposta.status, resumo: resposta.resumo, pendente: resposta.pendente };
}
