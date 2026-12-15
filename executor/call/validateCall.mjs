// Que combinações de IA, modo e pasta existem. Função pura.
import { CallError } from "./callError.mjs";

const MODOS_DA_IA = Object.freeze({
  gemini: Object.freeze(["leitura", "implementacao"]),
  opencode: Object.freeze(["leitura", "publico"]),
});

/**
 * @param {{ ia?: string, modo?: string, pasta?: string }} pedido
 * @throws {CallError}
 */
export function validateCall({ ia, modo, pasta }) {
  if (!ia || !Object.hasOwn(MODOS_DA_IA, ia)) throw new CallError(`IA desconhecida: ${ia ?? "(nenhuma)"}; use ${Object.keys(MODOS_DA_IA).join(" ou ")}`);
  const modos = MODOS_DA_IA[ia];
  if (!modos.includes(modo)) throw new CallError(`modo ${modo ?? "(nenhum)"} não existe no ${ia}; use ${modos.join(" ou ")}`);
  if (!pasta && modo !== "publico") throw new CallError(`o modo ${modo} precisa de --pasta`);
}
