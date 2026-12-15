// Interpreta o stdout do OpenCode (--format json, uma linha JSON por evento): lê o part.text do último evento
// type "text" (aceitando JSON dentro de cerca ```), valida com invalidResponseReason e devolve a resposta. Função pura.
import { AdapterTimeoutError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { invalidResponseReason } from "../shared/responseSchema.mjs";

function removerCerca(texto) {
  const limpo = texto.trim();
  const casado = /^```[^\r\n]*\r?\n([\s\S]*)\r?\n[ \t]*```$/.exec(limpo);
  return casado ? casado[1].trim() : limpo;
}

/**
 * @param {{ codigo: number | null, stdout: string, prazoEsgotado: boolean }} saida
 * @param {{ registro: string, prazoEmMs: number }} contexto
 * @returns {{ status: string, resumo: string, pendente: string }}
 */
export function parseOutput(saida, { registro, prazoEmMs }) {
  if (saida.prazoEsgotado) throw new AdapterTimeoutError("opencode", prazoEmMs, registro);
  if (saida.codigo !== 0) throw new AdapterOutputError("opencode", saida.codigo, registro);

  let ultimoTexto = null;
  for (const linha of saida.stdout.split(/\r?\n/)) {
    const limpa = linha.trim();
    if (!limpa) continue;
    let evento;
    try {
      evento = JSON.parse(limpa);
    } catch (erro) {
      throw new AdapterResponseError("opencode", `a saída tem linha que não é JSON (${erro.message})`, registro);
    }
    if (evento !== null && typeof evento === "object" && evento.type === "text") {
      ultimoTexto = typeof evento.part?.text === "string" ? evento.part.text : null;
    }
  }

  if (ultimoTexto === null || ultimoTexto.trim() === "") {
    throw new AdapterResponseError("opencode", "a saída não trouxe texto de resposta", registro);
  }

  let resposta;
  try {
    resposta = JSON.parse(removerCerca(ultimoTexto));
  } catch (erro) {
    throw new AdapterResponseError("opencode", `o texto da resposta não é JSON (${erro.message})`, registro);
  }
  const motivo = invalidResponseReason(resposta);
  if (motivo) throw new AdapterResponseError("opencode", motivo, registro);
  return { status: resposta.status, resumo: resposta.resumo, pendente: resposta.pendente };
}
