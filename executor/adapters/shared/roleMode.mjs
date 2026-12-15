// O modo de uma parte pelo papel: quem escreve é implementação, o resto é leitura.
import { ROLES } from "../../plan/roles.mjs";

/** @param {string} papel um papel de executor/plan/roles.mjs @returns {"leitura" | "implementacao"} */
export function roleMode(papel) {
  if (!Object.hasOwn(ROLES, papel)) throw new Error(`papel desconhecido: ${papel}`);
  return ROLES[papel].escreve ? "implementacao" : "leitura";
}
