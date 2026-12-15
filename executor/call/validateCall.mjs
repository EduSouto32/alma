// Which combinations of AI, mode and folder exist. Pure function.
import { CallError } from "./callError.mjs";

const MODES_BY_AI = Object.freeze({
  gemini: Object.freeze(["leitura", "implementacao"]),
  opencode: Object.freeze(["leitura", "publico"]),
});

/**
 * @param {{ ia?: string, modo?: string, pasta?: string }} request
 * @throws {CallError}
 */
export function validateCall({ ia, modo, pasta }) {
  if (!ia || !Object.hasOwn(MODES_BY_AI, ia)) throw new CallError(`unknown AI: ${ia ?? "(none)"}; use ${Object.keys(MODES_BY_AI).join(" or ")}`);
  const modes = MODES_BY_AI[ia];
  if (!modes.includes(modo)) throw new CallError(`mode ${modo ?? "(none)"} does not exist in ${ia}; use ${modes.join(" or ")}`);
  if (!pasta && modo !== "publico") throw new CallError(`the mode ${modo} needs --pasta`);
}
