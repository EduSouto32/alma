// Runs the parts of a wave: one worktree per part, all created from the integration at the start of the wave, and up to
// `maxConcurrent` parts at the same time. Each outcome goes to the record.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { createWorktree } from "../worktrees/createWorktree.mjs";
import { firstFreeAttempt } from "../worktrees/firstFreeAttempt.mjs";
import { resolveBase } from "../worktrees/resolveBase.mjs";
import { LOGS_FOLDER, logPaths } from "./logPaths.mjs";
import { removeWithoutLoss } from "./removeWithoutLoss.mjs";
import { runWithLimit } from "./runWithLimit.mjs";
import { runOnePart } from "./runOnePart.mjs";

export const MAX_CONCURRENT_PARTS = 8;

/**
 * @param {{
 *   choices: ({ part: import("../plan/validatePlan.mjs").Part } & import("./chooseExecutor.mjs").Choice)[], context: object
 * }} data each part comes with the executor chosen for it. context: execution, check, repoRoot, integrationBranch, tempFolder, executionFolder, writer, gitQueue,
 *   adapters, warn, notes (list that receives what the owner needs to see), and optionally signal, maxConcurrent,
 *   adapterTimeoutMs, checkTimeoutMs, runCheck, reviewer, reviewerTimeoutMs
 * An infrastructure error (record, worktree, git) propagates after the parts already in progress finish; no new one starts.
 */
export async function runWave({ choices, context }) {
  await mkdir(path.join(context.executionFolder, LOGS_FOLDER), { recursive: true });
  const base = await resolveBase({ repoRoot: context.repoRoot, base: context.integrationBranch });
  const jobs = [];
  for (const chosen of choices) {
    const { part } = chosen;
    if (context.signal?.aborted) break;
    try {
      const worktreeData = { repoRoot: context.repoRoot, execution: context.execution, part: part.id, tempFolder: context.tempFolder };
      const recorded = context.writer.record().parts.find((item) => item.id === part.id).attempts;
      const attempt = await firstFreeAttempt({ ...worktreeData, from: recorded + 1 });
      const { folder, branch } = await createWorktree({ ...worktreeData, attempt, base });
      jobs.push({ ...chosen, worktree: { folder, branch, base, attempt } });
    } catch (error) {
      jobs.push({ ...chosen, creationFailure: `${error.name}: ${error.message}` });
    }
  }
  const started = new Set();
  try {
    await runWithLimit(jobs, context.maxConcurrent ?? MAX_CONCURRENT_PARTS, (job) => {
      if (context.signal?.aborted) return undefined; // interrupted before starting: stays pending
      started.add(job);
      return runJob(job, context);
    });
  } finally {
    await removeUnusedWorktrees(jobs.filter((job) => job.worktree && !started.has(job)), context);
  }
}

/** Interruption or infrastructure error: the worktree of whoever did not even start has no work and leaves. */
async function removeUnusedWorktrees(jobs, context) {
  for (const { part, worktree } of jobs) {
    const note = await context.gitQueue(() =>
      removeWithoutLoss({
        repoRoot: context.repoRoot,
        execution: context.execution,
        part: part.id,
        tempFolder: context.tempFolder,
        attempt: worktree.attempt,
        base: context.integrationBranch,
      }),
    );
    if (note) context.notes.push(`${part.id}: ${note}`);
  }
}

async function runJob({ part, executor, switchReason, worktree, creationFailure }, context) {
  const { writer } = context;
  const attempt = writer.record().parts.find((item) => item.id === part.id).attempts + 1;
  const logs = logPaths(context.executionFolder, part.id, attempt);
  await writer.changePart(part.id, "running", { log: logs.agy, worktree: worktree ?? null, executor, switchReason });
  context.warn(switchReason ? `${part.id}: running with ${executor} (${switchReason})` : `${part.id}: running`);
  const outcome = creationFailure
    ? { state: "failed", summary: `could not create the worktree: ${creationFailure}` }
    : await runOnePart({
        part,
        worktree,
        logs,
        execution: context.execution,
        check: context.check,
        integrationBranch: context.integrationBranch,
        repoRoot: context.repoRoot,
        tempFolder: context.tempFolder,
        adapter: context.adapters[executor],
        gitQueue: context.gitQueue,
        signal: context.signal,
        adapterTimeoutMs: context.adapterTimeoutMs,
        checkTimeoutMs: context.checkTimeoutMs,
        runCheck: context.runCheck,
        reviewer: context.reviewer,
        reviewerTimeoutMs: context.reviewerTimeoutMs,
      });
  if (outcome.note) context.notes.push(`${part.id}: ${outcome.note}`);
  await writer.changePart(part.id, outcome.state, { summary: outcome.summary, log: outcome.log, sha: outcome.sha });
  context.warn(`${part.id}: ${outcome.state}`);
}
