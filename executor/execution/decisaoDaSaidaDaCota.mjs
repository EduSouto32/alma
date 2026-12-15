// Tira a decisão da saída de standards/cota.mjs (a linha "Decisão: <decisão> — ..."). Função pura.
import { ErroDeExecucao } from "./erroDeExecucao.mjs";

export const DECISOES_DA_COTA = Object.freeze(["normal", "gemini-no-limite", "claude-no-limite", "os-dois-no-limite"]);

/** @param {string} saida @returns {string} */
export function decisaoDaSaidaDaCota(saida) {
  const decisao = /^Decis.o: (\S+)/m.exec(saida)?.[1];
  if (!DECISOES_DA_COTA.includes(decisao)) {
    throw new ErroDeExecucao(`a saída da cota não traz uma decisão conhecida: ${JSON.stringify(saida.slice(0, 200))}`);
  }
  return decisao;
}
