// Manual approval of a part in awaiting-review: merges into the integration exactly the commit the record holds
// (the one that passed the check) and marks the part done. Does not run other parts or the final check: that belongs to the resume.
import { MergeConflictError } from "../worktrees/mergeConflictError.mjs";
import { withLockedExecution } from "./withLockedExecution.mjs";
import { ExecutionError } from "./executionError.mjs";
import { mergeAndComplete } from "./partOutcomes.mjs";
import { createRecordWriter } from "./recordWriter.mjs";
import { createSerialQueue } from "./serialQueue.mjs";
import { readRecord } from "./readRecord.mjs";
import { updatePartState } from "./executionRecord.mjs";
import { executionLocation } from "./executionLocation.mjs";

const APPROVAL_SUMMARY = "approved by hand";

/**
 * @param {{ repoRoot: string, tempFolder: string, executionsFolder: string, execution: string, part: string,
 *           now?: () => Date, write?: Function, warn?: (line: string) => void }} data
 * @returns {Promise<{ approved: true, note: string | null } | { approved: false, reason: string }>}
 *   approved false: nothing was merged and the part stays in awaiting-review
 * @throws {ExecutionError} the execution or the part does not exist, the part is not awaiting review, or the execution is running
 */
export async function approvePart({ repoRoot, tempFolder, executionsFolder, execution, part: partId, now = () => new Date(), write, warn }) {
  const executionFolder = executionLocation(executionsFolder, execution);
  return withLockedExecution(executionFolder, async () => {
    const record = await readRecord(executionFolder);
    const part = record.parts.find((item) => item.id === partId);
    if (!part) throw new ExecutionError(`part ${JSON.stringify(partId)} does not exist in execution ${execution}`);
    if (part.state !== "awaiting-review") {
      throw new ExecutionError(`only a part in awaiting-review can be approved: part ${partId} is ${part.state}`);
    }
    if (!part.worktree || !part.sha) {
      throw new ExecutionError(`part ${partId} has no recorded worktree and commit: there is nothing to merge; ${howToRedo(execution, partId)}`);
    }
    const integrationBranch = record.integration?.branch;
    if (!integrationBranch) throw new ExecutionError(`execution ${execution} has no recorded integration branch`);

    const writer = createRecordWriter({ folder: executionFolder, record, now, write });
    // review: true makes a branch that moved away from the recorded sha leave the part in awaiting-review, instead of failing.
    const outcome = await merge({
      part: { id: part.id, review: true }, worktree: part.worktree, execution, repoRoot, tempFolder, integrationBranch,
      gitQueue: createSerialQueue(),
    }, part.sha, execution);
    if (outcome.state !== "done") return { approved: false, reason: outcome.reason };

    const instant = now();
    const summary = [part.summary, APPROVAL_SUMMARY, outcome.note].filter(Boolean).join("\n");
    const next = updatePartState(writer.record(), { part: part.id, state: "done", instant, summary });
    try {
      await writer.append({
        parts: next.parts.map((item) => (item.id === part.id ? { ...item, approval: { instant: instant.toISOString() } } : item)),
      });
    } catch (error) {
      // The merge is not undone: approving again would no longer find the branch. The resume reconciles the record with the integration.
      throw new Error(`the part is already in the integration, but the record was not saved; run node executor/resume.mjs ${execution}`, { cause: error });
    }
    return { approved: true, note: outcome.note ?? null };
  }, warn);
}

const howToRedo = (execution, part) => `to redo it from the current integration: node executor/resume.mjs ${execution} --redo ${part}`;

/** @returns {Promise<{ state: "done", note?: string } | { state: "awaiting-review", reason: string }>} */
async function merge(data, sha, execution) {
  const { branch } = data.worktree;
  const partId = data.part.id;
  try {
    const outcome = await mergeAndComplete(data, APPROVAL_SUMMARY, "", sha);
    if (outcome.state === "done") return { state: "done", note: outcome.note };
    return {
      state: "awaiting-review",
      reason: `not merged: ${outcome.reason}\nThe part stays in awaiting-review. The recorded commit is ${sha}: reset branch ${branch} to it in the worktree and approve again, or ${howToRedo(execution, partId)}`,
    };
  } catch (error) {
    if (!(error instanceof MergeConflictError)) throw error;
    return {
      state: "awaiting-review",
      reason: `not merged: ${error.message}\nThe part stays in awaiting-review. Do not touch the branch (changing the commit makes the approval refuse): ${howToRedo(execution, partId)}`,
    };
  }
}
