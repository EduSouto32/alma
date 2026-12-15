// Who runs a part, by its role, by the quota and by who has an adapter. Pure function.
import { ROLES } from "../plan/roles.mjs";

/** opencode runs on a free model: it does not spend the quota of either AI. */
const AI_OF_EXECUTOR = Object.freeze({ gemini: "Gemini", opencode: null, implementer: "Claude", tester: "Claude" });
const AIS_AT_LIMIT = Object.freeze({
  "gemini-at-limit": ["Gemini"],
  "claude-at-limit": ["Claude"],
  "both-at-limit": ["Gemini", "Claude"],
});

/**
 * @typedef {{ executor: string, switchReason: string | null }} Choice
 * @param {object} input
 * @param {{ id: string, role: string, review?: boolean }} input.part
 * @param {{ id: string, role: string }[]} input.parts all the plan's parts, in its order
 * @param {string | null} input.decision the quota decision; null for those who stay at the limit
 * @param {string[]} input.available the executors with an adapter
 * @param {Choice | null} input.stored the choice recorded in the previous attempt
 * @returns {Choice | { wait: string }}
 */
export function chooseExecutor({ part, parts, decision, available, stored }) {
  const atLimit = AIS_AT_LIMIT[decision] ?? [];
  // With both at the limit there is no one to drive or to check: wait for what would be free.
  if (atLimit.length === 2) return { wait: "Claude and Gemini are at the quota limit" };
  if (part.review === true && atLimit.includes("Claude")) {
    return { wait: "Claude at the quota limit, and the part requires review" };
  }

  const role = ROLES[part.role];
  const hasSlack = (executor) => !atLimit.includes(AI_OF_EXECUTOR[executor]);
  const canRun = (executor) => hasSlack(executor) && available.includes(executor);

  // The recorded choice only counts if the role still admits it: the part may have changed role between attempts.
  if (stored && [role.executor, role.backup].includes(stored.executor) && canRun(stored.executor)) {
    return { executor: stored.executor, switchReason: stored.switchReason };
  }

  let executorOfTurn = executorOfTurnFor(part, parts, role);
  let switchReason = null;
  if (executorOfTurn !== role.executor && !available.includes(executorOfTurn)) {
    switchReason = `${executorOfTurn} unavailable: the part stays with ${role.executor}`;
    executorOfTurn = role.executor;
  }

  if (hasSlack(executorOfTurn)) {
    if (available.includes(executorOfTurn)) return { executor: executorOfTurn, switchReason };
    return { wait: `${executorOfTurn} unavailable` };
  }

  const quotaMessage = `${AI_OF_EXECUTOR[executorOfTurn]} at the quota limit`;
  if (role.backup === null) return { wait: `${quotaMessage}, and the role "${part.role}" does not switch executor` };
  if (!canRun(role.backup)) return { wait: `${quotaMessage}, and the reserve ${role.backup} is unavailable` };
  return { executor: role.backup, switchReason: quotaMessage };
}

/** When split, the parts of the role alternate by their position in the plan: executor, reserve, executor... */
function executorOfTurnFor(part, parts, role) {
  if (!role.splitWithBackup) return role.executor;
  const position = parts.filter((other) => other.role === part.role).findIndex((other) => other.id === part.id);
  if (position === -1) throw new Error(`part "${part.id}" is not in the plan`);
  return position % 2 === 0 ? role.executor : role.backup;
}
