// O modo de uma parte pelo papel: quem escreve é implementação, o resto é leitura.
import { PAPEIS } from "../../plan/papeis.mjs";

/** @param {string} papel um papel de executor/plan/papeis.mjs @returns {"leitura" | "implementacao"} */
export function modoDoPapel(papel) {
  if (!Object.hasOwn(PAPEIS, papel)) throw new Error(`papel desconhecido: ${papel}`);
  return PAPEIS[papel].escreve ? "implementacao" : "leitura";
}
