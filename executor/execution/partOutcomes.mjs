// The outcomes a part can have, and the end-of-path steps that runOnePart and reviewPart share.
import { BranchOutsideRecordError } from "../worktrees/branchOutsideRecordError.mjs";
import { mergePartIntoIntegration } from "../worktrees/mergePartIntoIntegration.mjs";
import { partMergeMessage } from "./mergeMessage.mjs";
import { removeWithoutLoss } from "./removeWithoutLoss.mjs";

/**
 * note: what the owner needs to know about the worktree that was left behind (the list of what remained), for the final output.
 * sha: the part's recorded commit, when it exists; the record keeps it for the resume.
 * reason: only in the "not merged" outcome (branch outside the recorded sha), for whoever decides the message; it never goes into the record.
 * @typedef {{ state: "done" | "failed" | "blocked" | "awaiting-review", summary: string, log?: string, note?: string, sha?: string, reason?: string }} PartOutcome
 */

export const INTERRUPTION_SUMMARY = "interrupted";

export const withPending = (response) => (response.pending.trim() === "" ? response.summary : `${response.summary}\nPending: ${response.pending}`);

/** The subject is short and fixed; the task goes in the body. */
export const partCommitMessage = (part) => `part ${part.id}\n\n${part.task.trim()}`;

/** Outcome in which the worktree is kept for inspection. */
export function kept(data, summary, state) {
  return { state, summary, note: `worktree kept at ${data.worktree.folder} (part ${data.part.id}: ${state})` };
}

/** The error travels along: almost always it is just the effect of the abort, but it can be a real failure that coincided with it. */
export function interrupted(data, log, error) {
  const summary = error ? `${INTERRUPTION_SUMMARY} (${error.name}: ${error.message})` : INTERRUPTION_SUMMARY;
  return { ...kept(data, summary, "failed"), log };
}

/** The worktree and branch stay for review (or for the owner); the reason goes in the summary. */
export function awaitingReview(data, summary, log, sha) {
  const { part, worktree } = data;
  return {
    state: "awaiting-review",
    summary: `${summary}\nbranch ${worktree.branch} kept for review`,
    log,
    ...(sha && { sha }),
    note: `worktree kept at ${worktree.folder} (part ${part.id}: awaiting review, branch ${worktree.branch})`,
  };
}

/**
 * Merges the recorded commit (not the branch by name) and removes the worktree. If the branch moved after the record, nothing is
 * merged: a part with review stays in awaiting-review, a part without review fails, and the worktree stays in both cases.
 * A merge that was done never becomes a failure: if cleaning the worktree throws after it, the part is ready with a note.
 */
export async function mergeAndComplete(data, summary, log, recordedSha) {
  try {
    await data.gitQueue(() =>
      mergePartIntoIntegration({
        repoRoot: data.repoRoot, integrationBranch: data.integrationBranch, partBranch: data.worktree.branch,
        partSha: recordedSha, message: partMergeMessage(data.part.id),
      }),
    );
  } catch (error) {
    if (!(error instanceof BranchOutsideRecordError)) throw error;
    const withReason = `${summary}\nnot merged: ${error.message}`;
    const notMerged = data.part.review === true ? awaitingReview(data, withReason, log, recordedSha) : { ...kept(data, withReason, "failed"), log, sha: recordedSha };
    return { ...notMerged, reason: error.message };
  }
  let note;
  try {
    note = await removePartWorktree(data);
  } catch (error) {
    note = `the part is already in the integration, but the worktree was not removed: ${error.name}: ${error.message} (${data.worktree.folder})`;
  }
  return { state: "done", summary: [summary, note].filter(Boolean).join("\n"), log, sha: recordedSha, ...(note && { note }) };
}

export function removePartWorktree(data) {
  return data.gitQueue(() =>
    removeWithoutLoss({
      repoRoot: data.repoRoot,
      execution: data.execution,
      part: data.part.id,
      tempFolder: data.tempFolder,
      attempt: data.worktree.attempt,
      base: data.integrationBranch,
    }),
  );
}
