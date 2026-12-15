// The automatic review of a part with `review: true`, after the check passes: reviewer → (PASSED merges) or
// (FAILED: a single fix by the same adapter, check again, re-review of the fix's diff only).
// Never merges without PASSED, and merges the commit that was reviewed, not the branch by name.
// NOT_PROVEN, a reviewer error or a part with no change stay in awaiting-review with the reason in the summary.
import { ROLES } from "../plan/roles.mjs";
import { verifyCheck, recordWork } from "./checkPart.mjs";
import { awaitingReview, withPending, interrupted, mergeAndComplete, kept } from "./partOutcomes.mjs";
import { describeReview } from "./describeReview.mjs";
import { readPartDiff } from "./readPartDiff.mjs";
import { validateReviewerResponse } from "./validateReviewerResponse.mjs";
import { revertToRecorded } from "./revertToRecorded.mjs";

/**
 * @param {object} data the same as runOnePart, plus `reviewer` and `reviewerTimeoutMs`
 * @param {{ summary: string, recorded: { committed: boolean, alreadyRecorded?: boolean, sha: string } }} step
 * @returns {Promise<import("./partOutcomes.mjs").PartOutcome>}
 */
export async function reviewPart(data, { summary, recorded }) {
  const step = { log: data.logs.check };
  try {
    return await review(data, { summary, recorded }, step);
  } catch (error) {
    // The log is the one of the step where the error happened, not the first round's.
    if (data.signal?.aborted) return interrupted(data, step.log, error);
    return { ...kept(data, `${error.name}: ${error.message}`, "failed"), log: step.log };
  }
}

async function review(data, { summary, recorded }, step) {
  const { part, worktree, logs } = data;
  // "Already recorded" (the review runs) is different from "nothing changed since the base" (there is nothing to review).
  if (!recorded.committed && !recorded.alreadyRecorded) {
    return awaitingReview(data, `${summary}\nreview did not run: the part changed nothing`, logs.check, recorded.sha);
  }
  step.log = logs.diff;
  const diff = await readPartDiff({ folder: worktree.folder, from: worktree.base, until: recorded.sha, file: logs.diff });
  const mode = ROLES[part.role].reviewRequired ? "adversarial" : "normal";
  step.log = logs.reviewResult;
  const first = await askReviewer(data, { part, diff, mode, previousFindings: [] }, logs.reviewResult, recorded.sha);
  if (first.outcome) return first.outcome;

  const reviewSummary = `${summary}\n${describeReview("review", first.reviewResult)}`;
  if (first.reviewResult.verdict === "PASSED") return mergeAndComplete(data, reviewSummary, logs.reviewResult, recorded.sha);
  if (first.reviewResult.verdict !== "FAILED") return awaitingReview(data, reviewSummary, logs.reviewResult, recorded.sha);
  return fixAndReReview(data, { summary: reviewSummary, previousSha: recorded.sha, findings: blockingFindings(first.reviewResult) }, step);
}

const blockingFindings = ({ findings }) => findings.filter((finding) => finding.blocks);

async function fixAndReReview(data, { summary, previousSha, findings }, step) {
  const { part, worktree, logs } = data;
  step.log = logs.fix;
  await revertToRecorded({ folder: worktree.folder, sha: previousSha });
  const response = await data.adapter({ ...part, fix: findings }, {
    folder: worktree.folder, logFile: logs.fix, timeoutMs: data.adapterTimeoutMs, signal: data.signal,
  });
  if (data.signal?.aborted) return interrupted(data, logs.fix);
  if (response.status !== "DONE") {
    return { ...kept(data, `${summary}\nfix ${response.status}: ${withPending(response)}`, "blocked"), log: logs.fix };
  }
  if (response.unrequestedFiles.length > 0) {
    return { ...kept(data, `${summary}\nthe fix changed outside the request: ${response.unrequestedFiles.join(", ")}`, "failed"), log: logs.fix };
  }
  const recorded = await recordWork(data);
  if (!recorded.committed) return awaitingReview(data, `${summary}\nfix: changed nothing`, logs.fix, previousSha);
  step.log = logs.fixCheck;
  const checkFailure = await verifyCheck(data, logs.fixCheck, recorded.sha);
  if (checkFailure) return { ...checkFailure, summary: `${summary}\nfix: ${checkFailure.summary}` };

  step.log = logs.fixDiff;
  const diff = await readPartDiff({ folder: worktree.folder, from: previousSha, until: recorded.sha, file: logs.fixDiff });
  step.log = logs.reReview;
  const second = await askReviewer(data, { part, diff, mode: "re-review", previousFindings: findings }, logs.reReview, recorded.sha);
  if (second.outcome) return { ...second.outcome, summary: `${summary}\n${second.outcome.summary}` };
  const finalSummary = `${summary}\n${describeReview("re-review", second.reviewResult)}`;
  if (second.reviewResult.verdict === "PASSED") return mergeAndComplete(data, finalSummary, logs.reReview, recorded.sha);
  return awaitingReview(data, finalSummary, logs.reReview, recorded.sha);
}

/** @returns {Promise<{ reviewResult: object } | { outcome: import("./partOutcomes.mjs").PartOutcome }>} */
async function askReviewer(data, request, log, sha) {
  let reviewResult;
  try {
    reviewResult = await data.reviewer(request, { folder: data.worktree.folder, logFile: log, timeoutMs: data.reviewerTimeoutMs, signal: data.signal });
  } catch (error) {
    if (data.signal?.aborted) return { outcome: interrupted(data, log, error) };
    return { outcome: awaitingReview(data, `reviewer error (${request.mode}): ${error.name}: ${error.message}`, log, sha) };
  }
  if (data.signal?.aborted) return { outcome: interrupted(data, log) };
  const problem = validateReviewerResponse(reviewResult);
  if (problem) {
    return { outcome: awaitingReview(data, `invalid reviewer response (${request.mode}): ${problem}`, log, sha) };
  }
  return { reviewResult };
}
