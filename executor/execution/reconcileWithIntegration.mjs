// First step of the resume: makes the record agree with what git proves. A part not ready whose merge is already in the integration
// becomes "pronta" (the process died after merging and before saving); "rodando" without a merge becomes "falhou" (the process died).
// The sha of a failed part does not prove a green check: the merge is the only proof.
import { ExecutionError } from "./executionError.mjs";
import { transitionState } from "./partState.mjs";

export const FOUND_MERGE_SUMMARY = "merge found in the integration; the record did not manage to save it";
export const DEAD_PROCESS_SUMMARY = "the process died before saving the part's outcome";

/**
 * What the reconciliation will do, without saving anything: for each part, the state it will have afterwards.
 * @param {import("./executionRecord.mjs").RegistroDaExecucao["partes"]} parts
 * @param {Set<string>} merged ids with a merge commit in the integration
 * @returns {Map<string, "pronta" | "falhou">} only the parts that change
 * @throws {ExecutionError} a merged part in a state from which "pronta" is not reachable (inconsistent record)
 */
export function planReconciliation(parts, merged) {
  const changes = new Map();
  for (const parte of parts) {
    if (parte.estado === "pronta") continue;
    if (merged.has(parte.id)) {
      try {
        transitionState(parte.estado, "pronta");
      } catch (error) {
        throw new ExecutionError(`the record is inconsistent: part ${JSON.stringify(parte.id)} is ${parte.estado}, but the integration already has its merge`, { cause: error });
      }
      changes.set(parte.id, "pronta");
    } else if (parte.estado === "rodando") {
      changes.set(parte.id, "falhou");
    }
  }
  return changes;
}

/** @param {ReturnType<typeof import("./recordWriter.mjs").createRecordWriter>} writer  @param {Map<string, "pronta" | "falhou">} changes */
export async function applyReconciliation(writer, changes) {
  for (const [id, state] of changes) {
    await writer.mudarParte(id, state, { resumo: state === "pronta" ? FOUND_MERGE_SUMMARY : DEAD_PROCESS_SUMMARY });
  }
}
