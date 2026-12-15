// Takes the integration of a finished execution to the owner's branch, in a single commit, with their hooks and the check.
// Everything runs under the execution's lock, which is taken before the record is read.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { withLockedExecution } from "../execution/withLockedExecution.mjs";
import { executionLocation } from "../execution/executionLocation.mjs";
import { readRecord } from "../execution/readRecord.mjs";
import { GitError } from "../worktrees/gitError.mjs";
import { runGit } from "../worktrees/runGit.mjs";
import { appendToRecord } from "./appendToRecord.mjs";
import { filesChangedByHook } from "./filesChangedByHook.mjs";
import { promotionPaths } from "./promotionPaths.mjs";
import { commitInOwnerTree } from "./commitInOwnerTree.mjs";
import { checkOwnerTree, readTreeChanges } from "./checkOwnerTree.mjs";
import { PromotionFailure } from "./promotionFailure.mjs";
import { buildCandidate } from "./buildCandidate.mjs";
import { buildPromotionMessage } from "./buildPromotionMessage.mjs";
import { recordRejectionReason } from "./recordRejectionReason.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";
import { verifyCandidate } from "./verifyCandidate.mjs";

async function branchTip(git, repoRoot, branch, role) {
  try {
    return (await git(["rev-parse", "--verify", "--end-of-options", `refs/heads/${branch}^{commit}`], { cwd: repoRoot })).trim();
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    throw new PromotionRejection(`the ${role} branch ${branch} does not exist`);
  }
}

async function writeMessage(file, text) {
  if (typeof text !== "string" || text.trim() === "") throw new PromotionRejection("the commit message is empty");
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, text.endsWith("\n") ? text : `${text}\n`);
}

/**
 * @param {{ repoRoot: string, tempFolder: string, executionsFolder: string, execution: string, branch: string,
 *           message?: string, now?: () => Date, warn?: (line: string) => void, checkTimeoutMs?: number,
 *           commitTimeoutMs?: number, signal?: AbortSignal, runCheck?: Function, git?: typeof runGit }} data
 * @returns {Promise<{ result: "promoted", sha: string, from: string, note: string | null } | { result: "nothing-to-promote" }>}
 * @throws {PromotionRejection} nothing was touched (exit code 2)
 * @throws {import("../execution/executionError.mjs").ExecutionError} nonexistent execution, invalid record or another process's lock (exit code 2)
 * @throws {PromotionFailure} check, hook or infrastructure (exit code 1)
 */
export async function promoteExecution({
  repoRoot, tempFolder, executionsFolder, execution, branch, message, now = () => new Date(), warn = () => {},
  checkTimeoutMs, commitTimeoutMs, signal, runCheck, runOwnerGit, git = runGit,
}) {
  const executionFolder = executionLocation(executionsFolder, execution);
  return withLockedExecution(executionFolder, () => promoteUnderLock({
    repoRoot, tempFolder, executionFolder, execution, branch, message, now, warn, checkTimeoutMs, commitTimeoutMs, signal, runCheck, runOwnerGit, git,
  }), warn);
}

async function promoteUnderLock({
  repoRoot, tempFolder, executionFolder, execution, branch, message, now, warn, checkTimeoutMs, commitTimeoutMs, signal, runCheck, runOwnerGit, git,
}) {
  const record = await readRecord(executionFolder);
  const tip = record.integration?.branch ? await branchTip(git, repoRoot, record.integration.branch, "integration") : null;
  const refusal = recordRejectionReason(record, tip);
  if (refusal) throw new PromotionRejection(refusal);
  await branchTip(git, repoRoot, branch, "destination");

  const head = await checkOwnerTree({ repoRoot, branch, git }).catch((error) => {
    if (error.byTreeChanges && record.promotionInProgress) throw new PromotionRejection(`${error.message}\n${interruptedPromotionWarning(record.promotionInProgress)}`, { cause: error });
    throw error;
  });
  const { branch: integrationBranch, sha: integrationSha } = record.integration;
  const { tree, headTree, integrationTree } = await buildCandidate({ repoRoot, branch, head, integrationBranch, integrationSha, git });
  if (tree === headTree) {
    // It may be a promotion commit that the record did not manage to write: the record now says the branch has the content.
    await appendToRecord(executionFolder, { promotion: { branch, from: head, sha: head, instant: now().toISOString(), note: "the branch already had this content" }, promotionInProgress: null });
    return { result: "nothing-to-promote" };
  }

  const paths = promotionPaths(executionFolder);
  await writeMessage(paths.message, message ?? buildPromotionMessage(record));
  const notes = [];
  let commit;
  let marked = false;
  try {
    if (tree === integrationTree && record.finalCheck?.green === true) {
      warn("the candidate is the integration tree, which the final check already proved");
    } else {
      warn(`running the check on the candidate (the tree of ${branch} differs from the integration)`);
      const { note } = await verifyCandidate({
        repoRoot, execution, head, tree, check: record.check, tempFolder, log: paths.check,
        partIds: record.parts.map((part) => part.id), timeoutMs: checkTimeoutMs, signal, runCheck, git,
      });
      if (note) notes.push(note);
    }
    commit = await commitInOwnerTree({
      repoRoot, branch, checkedHead: head, tree, messageFile: paths.message, log: paths.commit,
      execution, timeoutMs: commitTimeoutMs, signal, git, runOwnerGit,
      onStart: async () => {
        await appendToRecord(executionFolder, { promotionInProgress: { branch, from: head, instant: now().toISOString() } });
        marked = true;
      },
    });
  } catch (error) {
    const cleanTree = error instanceof PromotionRejection || (error instanceof PromotionFailure && !error.dirtyTree);
    if (error instanceof PromotionFailure) await recordFailure(executionFolder, { branch, error, now, dropMark: marked && cleanTree });
    else if (marked && cleanTree) await appendToRecord(executionFolder, { promotionInProgress: null });
    throw error;
  }

  const { sha, tree: committedTree } = commit;
  const changed = await filesChangedByHook({ repoRoot, candidateTree: tree, committedTree, git });
  if (changed.length > 0) notes.push(`a hook changed the commit's tree; the check did not cover it: ${changed.join(", ")}`);
  const loose = await readTreeChanges(git, repoRoot);
  if (loose.length > 0) notes.push(`the hook left changes outside the commit:\n${loose.join("\n")}`);
  const note = notes.length > 0 ? notes.join("; ") : null;
  try {
    await appendToRecord(executionFolder, { promotion: { branch, from: head, sha, instant: now().toISOString(), note }, promotionInProgress: null });
  } catch (error) {
    throw new PromotionFailure(`the commit ${sha} was made in ${branch}, but the record could not be updated: ${error.message}`, { cause: error });
  }
  return { result: "promoted", sha, from: head, note };
}

/** The reason for an interruption is always "interrupted"; the whole message goes in `detail`. If even that cannot be written, the original message stays. */
async function recordFailure(executionFolder, { branch, error, now, dropMark }) {
  const fields = {
    lastPromotionFailure: {
      branch, instant: now().toISOString(), reason: error.interrupted ? "interrupted" : error.message, detail: error.message, stash: error.stash,
    },
  };
  if (dropMark) fields.promotionInProgress = null;
  try {
    await appendToRecord(executionFolder, fields);
  } catch (errorWhenWriting) {
    error.message += ` (and the record could not be updated: ${errorWhenWriting.message})`;
  }
}

function interruptedPromotionWarning({ from, instant }) {
  return `These changes may be from an interrupted promotion (started at ${instant} on ${from}). Nothing was undone. `
    + `Check with git status and git diff HEAD; if they are its, keep them with git stash push -u or go back with git reset --hard ${from}; `
    + "if git complains about .git/index.lock and no git is running, delete that file.";
}
