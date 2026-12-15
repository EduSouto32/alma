// The errors of a plan that has a part whose main executor has no adapter. The reserve is optional and does not count:
// without it, chooseExecutor leaves the part with the main executor or waiting. Pure function.
import { ROLES } from "../plan/roles.mjs";

/**
 * @param {{ partes: { id: string, papel: string }[] }} plano already validated plan
 * @param {string[]} executoresComAdaptador
 * @returns {string[]}
 */
export function executorsWithoutAdapter(plano, executoresComAdaptador) {
  return plano.partes
    .filter((parte) => !executoresComAdaptador.includes(ROLES[parte.papel].executor))
    .map((parte) => `part "${parte.id}": the role "${parte.papel}" belongs to executor "${ROLES[parte.papel].executor}", which has no adapter`);
}
