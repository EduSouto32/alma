// Which combinations of AI, mode and folder exist. Pure function.
import { CallError } from "./callError.mjs";

const MODES_BY_AI = Object.freeze({
  gemini: Object.freeze(["read", "implement"]),
  opencode: Object.freeze(["read", "public"]),
});

/**
 * @param {{ ia?: string, mode?: string, folder?: string }} request
 * @throws {CallError}
 */
export function validateCall({ ia, mode, folder }) {
  if (!ia || !Object.hasOwn(MODES_BY_AI, ia)) throw new CallError(`unknown AI: ${ia ?? "(none)"}; use ${Object.keys(MODES_BY_AI).join(" or ")}`);
  const modes = MODES_BY_AI[ia];
  if (!modes.includes(mode)) throw new CallError(`mode ${mode ?? "(none)"} does not exist in ${ia}; use ${modes.join(" or ")}`);
  if (!folder && mode !== "public") throw new CallError(`the mode ${mode} needs --folder`);
}
