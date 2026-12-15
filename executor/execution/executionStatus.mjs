// The final situation of the execution and the exit code of run.mjs. Pure function.
// Stopping by quota only counts if what was not finished is pending: failure, block or pending review is incomplete (code 1).
// Awaiting review is in that group because it needs human action: running again after the quota returns (code 3) would not resolve it.

export const CODE_ALL_DONE = 0;
export const CODE_FAILED_OR_BLOCKED = 1;
export const CODE_STOPPED_BY_QUOTA = 3;

/**
 * Interruption and infrastructure error outweigh the quota: the execution did not finish what it could.
 * @param {{ stoppedByQuota: boolean, interrupted?: boolean, infraError?: boolean, states: string[], finalCheck: { green: boolean } | null }} data
 * @returns {{ status: "completed" | "incomplete" | "interrupted" | "stopped-by-quota", code: number }}
 */
export function executionStatus({ stoppedByQuota, interrupted = false, infraError = false, states, finalCheck }) {
  if (interrupted) return { status: "interrupted", code: CODE_FAILED_OR_BLOCKED };
  if (infraError) return { status: "incomplete", code: CODE_FAILED_OR_BLOCKED };
  if (stoppedByQuota && states.every((state) => state === "done" || state === "pending")) return { status: "stopped-by-quota", code: CODE_STOPPED_BY_QUOTA };
  if (states.every((state) => state === "done") && finalCheck?.green === true) {
    return { status: "completed", code: CODE_ALL_DONE };
  }
  return { status: "incomplete", code: CODE_FAILED_OR_BLOCKED };
}
