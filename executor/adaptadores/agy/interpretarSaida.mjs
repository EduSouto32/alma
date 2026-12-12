// Interpreta o stdout do agy (--output-format json): o structured_output no formato do esquema. Função pura.
import { ErroDeRespostaDoAgy, ErroDeSaidaDoAgy, ErroDePrazoDoAgy } from "./errosDoAgy.mjs";
import { STATUS_DA_RESPOSTA } from "./esquemaDaResposta.mjs";

/**
 * @param {{ codigo: number | null, stdout: string, prazoEsgotado: boolean }} saida
 * @param {{ registro: string, prazoEmMs: number }} contexto
 * @returns {{ status: string, resumo: string, pendente: string }}
 */
export function interpretarSaida(saida, { registro, prazoEmMs }) {
  if (saida.prazoEsgotado) throw new ErroDePrazoDoAgy(prazoEmMs, registro);
  if (saida.codigo !== 0) throw new ErroDeSaidaDoAgy(saida.codigo, registro);

  let documento;
  try {
    documento = JSON.parse(saida.stdout);
  } catch (erro) {
    throw new ErroDeRespostaDoAgy(`o stdout não é JSON (${erro.message})`, registro);
  }
  const resposta = documento?.structured_output;
  if (resposta === null || typeof resposta !== "object" || Array.isArray(resposta)) {
    throw new ErroDeRespostaDoAgy("falta o structured_output", registro);
  }
  if (!STATUS_DA_RESPOSTA.includes(resposta.status)) {
    throw new ErroDeRespostaDoAgy(`status inválido: ${JSON.stringify(resposta.status)}`, registro);
  }
  if (typeof resposta.resumo !== "string" || typeof resposta.pendente !== "string") {
    throw new ErroDeRespostaDoAgy("resumo e pendente precisam ser texto", registro);
  }
  return { status: resposta.status, resumo: resposta.resumo, pendente: resposta.pendente };
}
