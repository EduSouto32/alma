// Checks that the owner's tree is still and clean on the requested branch, before any change to it.
import { existsSync } from "node:fs";
import path from "node:path";
import { GitError } from "../worktrees/gitError.mjs";
import { runGit, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";

const IN_PROGRESS_OPERATIONS = [
  ["MERGE_HEAD", "a merge"],
  ["rebase-merge", "a rebase"],
  ["rebase-apply", "a rebase"],
  ["CHERRY_PICK_HEAD", "a cherry-pick"],
  ["REVERT_HEAD", "a revert"],
];

async function operationInProgress(git, repoRoot) {
  for (const [name, description] of IN_PROGRESS_OPERATIONS) {
    const operationPath = (await git(["rev-parse", "--git-path", name], { cwd: repoRoot })).trim();
    if (existsSync(path.resolve(repoRoot, operationPath))) return description;
  }
  return null;
}

/** @returns {Promise<string[]>} the status lines (changes and untracked files; ignored ones do not count) */
export async function readTreeChanges(git, repoRoot) {
  const output = await git(["status", "--porcelain", "--untracked-files=all", "--ignore-submodules=none"], { cwd: repoRoot, timeoutMs: LONG_TIMEOUT_MS });
  return output.split(/\r?\n/).filter((line) => line.trim() !== "");
}

/**
 * @returns {Promise<string>} the HEAD commit
 * @throws {PromotionRejection}
 */
export async function checkOwnerTree({ repoRoot, branch, git = runGit }) {
  let current;
  try {
    current = (await git(["symbolic-ref", "--quiet", "HEAD"], { cwd: repoRoot })).trim();
  } catch (error) {
    if (error instanceof GitError && error.cause?.code === 1) {
      throw new PromotionRejection(`the HEAD of ${repoRoot} is detached (no branch); switch to ${branch} before promoting`);
    }
    throw error;
  }
  if (current !== `refs/heads/${branch}`) {
    throw new PromotionRejection(`${repoRoot} is on ${current.replace(/^refs\/heads\//, "")}, not on ${branch}; switch to ${branch} before promoting`);
  }
  const inProgress = await operationInProgress(git, repoRoot);
  if (inProgress) throw new PromotionRejection(`there is ${inProgress} in progress in ${repoRoot}; finish or abort it before promoting`);
  const changes = await readTreeChanges(git, repoRoot);
  if (changes.length > 0) {
    const refusal = new PromotionRejection(`the tree of ${repoRoot} has changes or untracked files; stash them before promoting:\n${changes.join("\n")}`);
    refusal.byTreeChanges = true;
    throw refusal;
  }
  return (await git(["rev-parse", "--verify", "HEAD^{commit}"], { cwd: repoRoot })).trim();
}
