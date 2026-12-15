// Interpreta o stdout do OpenCode (--format json, uma linha JSON por evento): lê o part.text do último evento
// type "text" (aceitando JSON dentro de cerca ```), valida com motivoDaRespostaInvalida e devolve a resposta. Função pura.
import { ErroDePrazoDoAdaptador, ErroDeRespostaDoAdaptador, ErroDeSaidaDoAdaptador } from "../shared/errosDoAdaptador.mjs";
import { motivoDaRespostaInvalida } from "../shared/esquemaDaResposta.mjs";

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
export function interpretarSaida(saida, { registro, prazoEmMs }) {
  if (saida.prazoEsgotado) throw new ErroDePrazoDoAdaptador("opencode", prazoEmMs, registro);
  if (saida.codigo !== 0) throw new ErroDeSaidaDoAdaptador("opencode", saida.codigo, registro);

  let ultimoTexto = null;
  for (const linha of saida.stdout.split(/\r?\n/)) {
    const limpa = linha.trim();
    if (!limpa) continue;
    let evento;
    try {
      evento = JSON.parse(limpa);
    } catch (erro) {
      throw new ErroDeRespostaDoAdaptador("opencode", `a saída tem linha que não é JSON (${erro.message})`, registro);
    }
    if (evento !== null && typeof evento === "object" && evento.type === "text") {
      ultimoTexto = typeof evento.part?.text === "string" ? evento.part.text : null;
    }
  }

  if (ultimoTexto === null || ultimoTexto.trim() === "") {
    throw new ErroDeRespostaDoAdaptador("opencode", "a saída não trouxe texto de resposta", registro);
  }

  let resposta;
  try {
    resposta = JSON.parse(removerCerca(ultimoTexto));
  } catch (erro) {
    throw new ErroDeRespostaDoAdaptador("opencode", `o texto da resposta não é JSON (${erro.message})`, registro);
  }
  const motivo = motivoDaRespostaInvalida(resposta);
  if (motivo) throw new ErroDeRespostaDoAdaptador("opencode", motivo, registro);
  return { status: resposta.status, resumo: resposta.resumo, pendente: resposta.pendente };
}
