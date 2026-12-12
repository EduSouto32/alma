// Os dois modos de uma parte e o --mode do agy de cada um. Nunca "auto". Leitura em "plan" não impede escrita (ver arquivosSemPedido).
import { PAPEIS } from "../../plano/papeis.mjs";

export const MODO_DO_AGY = Object.freeze({ leitura: "plan", implementacao: "accept-edits" });

/** @param {string} papel um papel de executor/plano/papeis.mjs @returns {"leitura" | "implementacao"} */
export function modoDoPapel(papel) {
  if (!Object.hasOwn(PAPEIS, papel)) throw new Error(`papel desconhecido: ${papel}`);
  return PAPEIS[papel].escreve ? "implementacao" : "leitura";
}
