// First step of the resume: makes the record agree with what git proves. A part not ready whose merge is already in the integration
// becomes "done" (the process died after merging and before saving); "running" without a merge becomes "failed" (the process died).
// The sha of a failed part does not prove a green check: the merge is the only proof.
import { ExecutionError } from "./executionError.mjs";
import { transitionState } from "./partState.mjs";

export const FOUND_MERGE_SUMMARY = "merge found in the integration; the record did not manage to save it";
export const DEAD_PROCESS_SUMMARY = "the process died before saving the part's outcome";

/**
 * What the reconciliation will do, without saving anything: for each part, the state it will have afterwards.
 * @param {import("./executionRecord.mjs").ExecutionRecord["parts"]} parts
 * @param {Set<string>} merged ids with a merge commit in the integration
 * @returns {Map<string, "done" | "failed">} only the parts that change
 * @throws {ExecutionError} a merged part in a state from which "done" is not reachable (inconsistent record)
 */
export function planReconciliation(parts, merged) {
  const changes = new Map();
  for (const part of parts) {
    if (part.state === "done") continue;
    if (merged.has(part.id)) {
      try {
        transitionState(part.state, "done");
      } catch (error) {
        throw new ExecutionError(`the record is inconsistent: part ${JSON.stringify(part.id)} is ${part.state}, but the integration already has its merge`, { cause: error });
      }
      changes.set(part.id, "done");
    } else if (part.state === "running") {
      changes.set(part.id, "failed");
    }
  }
  return changes;
}

/** @param {ReturnType<typeof import("./recordWriter.mjs").createRecordWriter>} writer  @param {Map<string, "done" | "failed">} changes */
export async function applyReconciliation(writer, changes) {
  for (const [id, state] of changes) {
    await writer.changePart(id, state, { summary: state === "done" ? FOUND_MERGE_SUMMARY : DEAD_PROCESS_SUMMARY });
  }
}
