// Interpreta o stdout do agy (--output-format json): o structured_output no formato do esquema. Função pura.
import { ErroDePrazoDoAdaptador, ErroDeRespostaDoAdaptador, ErroDeSaidaDoAdaptador } from "../shared/errosDoAdaptador.mjs";
import { motivoDaRespostaInvalida } from "../shared/esquemaDaResposta.mjs";

/**
 * @param {{ codigo: number | null, stdout: string, prazoEsgotado: boolean }} saida
 * @param {{ registro: string, prazoEmMs: number }} contexto
 * @returns {{ status: string, resumo: string, pendente: string }}
 */
export function interpretarSaida(saida, { registro, prazoEmMs }) {
  if (saida.prazoEsgotado) throw new ErroDePrazoDoAdaptador("agy", prazoEmMs, registro);
  if (saida.codigo !== 0) throw new ErroDeSaidaDoAdaptador("agy", saida.codigo, registro);

  let documento;
  try {
    documento = JSON.parse(saida.stdout);
  } catch (erro) {
    throw new ErroDeRespostaDoAdaptador("agy", `o stdout não é JSON (${erro.message})`, registro);
  }
  const resposta = documento?.structured_output;
  const motivo = motivoDaRespostaInvalida(resposta);
  if (motivo) throw new ErroDeRespostaDoAdaptador("agy", motivo, registro);
  return { status: resposta.status, resumo: resposta.resumo, pendente: resposta.pendente };
}
