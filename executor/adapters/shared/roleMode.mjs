// A part's mode by its role: whoever writes is implementation, the rest is read mode.
import { ROLES } from "../../plan/roles.mjs";

/** @param {string} role a role from executor/plan/roles.mjs @returns {"leitura" | "implementacao"} */
export function roleMode(role) {
  if (!Object.hasOwn(ROLES, role)) throw new Error(`unknown role: ${role}`);
  return ROLES[role].escreve ? "implementacao" : "leitura";
}
