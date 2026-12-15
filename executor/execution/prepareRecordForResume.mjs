// Writes the start of the resume to the record: the resume entry, the reconciliation with git and the return to pending.
// It only runs inside the protected part of conductExecution: if a write fails, the execution still closes.
import { applyReconciliation } from "./reconcileWithIntegration.mjs";

/**
 * @param {{
 *   writer: ReturnType<typeof import("./recordWriter.mjs").createRecordWriter>,
 *   record: import("./executionRecord.mjs").ExecutionRecord, reconciliation: Map<string, "done" | "failed">,
 *   idsToRedo: string[], ignoreLimit: boolean, start: Date
 * }} data
 */
export async function prepareRecordForResume({ writer, record, reconciliation, idsToRedo, ignoreLimit, start }) {
  await writer.append({
    resumes: [...(record.resumes ?? []), {
      start: start.toISOString(), ignoreLimit, redo: idsToRedo,
      previousStatus: record.status ?? null, previousReason: record.reason ?? null,
    }],
    status: null, reason: null, end: null, finalCheck: null,
  });
  await applyReconciliation(writer, reconciliation);
  for (const part of writer.record().parts) {
    if (["failed", "blocked"].includes(part.state) || idsToRedo.includes(part.id)) await writer.changePart(part.id, "pending");
  }
}
