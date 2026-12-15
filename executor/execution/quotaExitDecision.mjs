// Extracts the decision from standards/quota.mjs output (the line "Decision: <decision> — ..."). Pure function.
import { ExecutionError } from "./executionError.mjs";

export const QUOTA_DECISIONS = Object.freeze(["normal", "gemini-at-limit", "claude-at-limit", "both-at-limit"]);

/** @param {string} output @returns {string} */
export function quotaExitDecision(output) {
  const decision = /^Decision: (\S+)/m.exec(output)?.[1];
  if (!QUOTA_DECISIONS.includes(decision)) {
    throw new ExecutionError(`the quota output has no known decision: ${JSON.stringify(output.slice(0, 200))}`);
  }
  return decision;
}
