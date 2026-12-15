// The path of a part inside the wave: adapter → record of the work → check → (review or merge into the integration).
// Never throws: every outcome, including error and interruption, comes back as a state and summary for the record.
import { ROLES } from "../plan/roles.mjs";
import { verifyCheck, recordWork } from "./checkPart.mjs";
import { withPending, interrupted, mergeAndComplete, kept, removePartWorktree } from "./partOutcomes.mjs";
import { reviewPart } from "./reviewPart.mjs";
import { runCheck as runDefaultCheck } from "./runCheck.mjs";

/**
 * @param {{
 *   part: import("../plan/validatePlan.mjs").Part, execution: string, check: string,
 *   worktree: { folder: string, branch: string, base: string }, integrationBranch: string,
 *   repoRoot: string, tempFolder: string, logs: ReturnType<typeof import("./logPaths.mjs").logPaths>,
 *   adapter: (part: object, options: { folder: string, logFile: string, timeoutMs?: number, signal?: AbortSignal }) => Promise<{ status: string, summary: string, pending: string, unrequestedFiles: string[] }>,
 *   reviewer?: Function, reviewerTimeoutMs?: number,
 *   gitQueue: <T>(task: () => Promise<T>) => Promise<T>, signal?: AbortSignal,
 *   adapterTimeoutMs?: number, checkTimeoutMs?: number, runCheck?: typeof runDefaultCheck
 * }} data
 * @returns {Promise<import("./partOutcomes.mjs").PartOutcome>}
 */
export async function runOnePart(data) {
  const { part, worktree, logs } = data;
  try {
    const response = await data.adapter(part, { folder: worktree.folder, logFile: logs.agy, timeoutMs: data.adapterTimeoutMs, signal: data.signal });
    if (data.signal?.aborted) return interrupted(data, logs.agy);
    if (response.status !== "DONE") {
      return { ...kept(data, `${response.status}: ${withPending(response)}`, "blocked"), log: logs.agy };
    }
    if (response.unrequestedFiles.length > 0) {
      return { ...kept(data, `the read-only part changed: ${response.unrequestedFiles.join(", ")}`, "failed"), log: logs.agy };
    }
    return ROLES[part.role].writes ? await completePartThatWrites(data, response) : await completePartThatReads(data, response);
  } catch (error) {
    if (data.signal?.aborted) return interrupted(data, logs.agy, error);
    return { ...kept(data, `${error.name}: ${error.message}`, "failed"), log: logs.agy };
  }
}

async function completePartThatReads(data, response) {
  const note = await removePartWorktree(data);
  return { state: "done", summary: [withPending(response), note].filter(Boolean).join("\n"), ...(note && { note }) };
}

async function completePartThatWrites(data, response) {
  const { part, logs } = data;
  const recorded = await recordWork(data);
  const checkFailure = await verifyCheck(data, logs.check, recorded.sha);
  if (checkFailure) return checkFailure;
  const summary = [withPending(response), recorded.committed ? null : "no change in the files"].filter(Boolean).join("\n");
  if (part.review === true) return reviewPart(data, { summary, recorded });
  return mergeAndComplete(data, summary, logs.check, recorded.sha);
}
