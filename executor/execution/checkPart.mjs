// The two steps that come after the adapter writes: record the work (scope and secrets) and run the check.
// They apply to the first round and to the fix requested by the review.
import { recordPartWork } from "../worktrees/recordPartWork.mjs";
import { describeCheckFailure } from "./describeCheckFailure.mjs";
import { interrupted, kept, partCommitMessage } from "./partOutcomes.mjs";
import { runCheck as runDefaultCheck } from "./runCheck.mjs";

/** @throws {import("../worktrees/partOutOfScopeError.mjs").PartOutOfScopeError} */
export function recordWork(data) {
  const { part, worktree } = data;
  return recordPartWork({ folder: worktree.folder, base: worktree.base, files: part.files, message: partCommitMessage(part) });
}

/** @returns {Promise<import("./partOutcomes.mjs").PartOutcome | null>} null if the check passed; `sha` is the commit already recorded, which the failure carries into the record */
export async function verifyCheck(data, log, sha) {
  const result = await (data.runCheck ?? runDefaultCheck)({
    command: data.check, cwd: data.worktree.folder, log, timeoutMs: data.checkTimeoutMs, signal: data.signal,
  });
  if (result.aborted) return interrupted(data, log);
  if (result.code !== 0 || result.timedOut) {
    return { ...kept(data, describeCheckFailure(result, log, data.checkTimeoutMs), "failed"), log, ...(sha && { sha }) };
  }
  return null;
}
