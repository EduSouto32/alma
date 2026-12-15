// The errors of a plan that has a part whose main executor has no adapter. The reserve is optional and does not count:
// without it, chooseExecutor leaves the part with the main executor or waiting. Pure function.
import { ROLES } from "../plan/roles.mjs";

/**
 * @param {{ parts: { id: string, role: string }[] }} plan already validated plan
 * @param {string[]} executorsWithAdapter
 * @returns {string[]}
 */
export function executorsWithoutAdapter(plan, executorsWithAdapter) {
  return plan.parts
    .filter((part) => !executorsWithAdapter.includes(ROLES[part.role].executor))
    .map((part) => `part "${part.id}": the role "${part.role}" belongs to executor "${ROLES[part.role].executor}", which has no adapter`);
}
