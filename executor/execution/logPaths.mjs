// Where the logs of a part and attempt live: next to the execution record, outside the worktrees. Pure function.
// Each step has its own file: the fix and the re-review do not overwrite those of the first round.
import path from "node:path";

export const LOGS_FOLDER = "logs";

/** @returns {{ agy: string, check: string, diff: string, review: string, fix: string, fixCheck: string, fixDiff: string, reReview: string }} */
export function logPaths(executionFolder, part, attempt) {
  const base = path.join(executionFolder, LOGS_FOLDER, `${part}-t${attempt}`);
  return {
    agy: `${base}.agy.log`,
    check: `${base}.check.log`,
    diff: `${base}.diff`,
    review: `${base}.review.log`,
    fix: `${base}.fix.agy.log`,
    fixCheck: `${base}.fix.check.log`,
    fixDiff: `${base}.fix.diff`,
    reReview: `${base}.re-review.log`,
  };
}

/** The log of the full check, run on the integration at the end. */
export function finalCheckLogPath(executionFolder) {
  return path.join(executionFolder, LOGS_FOLDER, "check-final.log");
}
