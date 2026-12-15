// The promotion commit, in the owner's tree, where their hooks really run (never --no-verify).
// read-tree -m -u HEAD <tree> brings the index and the files to the candidate; any failure is undone via undoPromotion,
// except when the death of git (deadline, interruption) was not confirmed: then nothing is undone, because a live hook may exist.
import { runGit } from "../worktrees/runGit.mjs";
import { filesThatWouldBeOverwritten } from "./filesThatWouldBeOverwritten.mjs";
import { checkOwnerTree } from "./checkOwnerTree.mjs";
import { undoPromotion } from "./undoPromotion.mjs";
import { PromotionFailure } from "./promotionFailure.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";
import { runOwnerGit as runOwnerGitDefault } from "./runOwnerGit.mjs";

const LOCK_HINT = "if git complains about .git/index.lock and no git is running, delete that file";

async function failWithUndo({ git, repoRoot, checkedHead, execution, reason, cause, interrupted = false }) {
  try {
    const { undone, stash, note } = await undoPromotion({ repoRoot, checkedHead, stashMessage: `soul-agents: state before undoing the promotion of ${execution}`, git });
    return new PromotionFailure(`${reason}; ${note}`, { stash, dirtyTree: !undone, interrupted, cause });
  } catch (error) {
    return new PromotionFailure(
      `${reason}; and undoing failed (${error.message})${error.stash ? `; the state is in stash ${error.stash}` : ""}; check the tree by hand (${LOCK_HINT})`,
      { stash: error.stash ?? null, dirtyTree: true, interrupted, cause },
    );
  }
}

/**
 * @param {{ onStart?: () => Promise<void> }} data `onStart` runs right before the read-tree (it is where the record marks the promotion as in progress)
 * @returns {Promise<{ sha: string, tree: string }>} the commit made and its tree (a hook may have changed it)
 * @throws {PromotionRejection} HEAD or status changed since the check, or an untracked file would be overwritten: nothing was touched
 * @throws {PromotionFailure} interruption, hook, commit or infrastructure; already undone when safe (`dirtyTree` says when it is not)
 */
export async function commitInOwnerTree({
  repoRoot, branch, checkedHead, tree, messageFile, log, execution, timeoutMs, signal, onStart = async () => {},
  git = runGit, runOwnerGit = runOwnerGitDefault,
}) {
  const current = await checkOwnerTree({ repoRoot, branch, git });
  if (current !== checkedHead) throw new PromotionRejection(`the HEAD of ${branch} changed from ${checkedHead} to ${current} during the promotion; nothing was changed`);
  const overwritten = await filesThatWouldBeOverwritten({ repoRoot, head: checkedHead, tree, git });
  if (overwritten.length > 0) {
    throw new PromotionRejection(`the promotion would overwrite files that exist here without being tracked (maybe ignored by .gitignore); move them before promoting:\n${overwritten.join("\n")}`);
  }
  if (signal?.aborted) throw new PromotionFailure("interrupted before touching the tree; nothing was changed", { interrupted: true });

  await onStart();
  try {
    await git(["read-tree", "-m", "-u", checkedHead, tree], { cwd: repoRoot });
  } catch (error) {
    throw await failWithUndo({ git, repoRoot, checkedHead, execution, reason: `read-tree failed: ${error.message}`, cause: error });
  }
  let result;
  try {
    result = await runOwnerGit(["commit", "-F", messageFile], { cwd: repoRoot, log, timeoutMs, signal });
  } catch (error) {
    throw await failWithUndo({ git, repoRoot, checkedHead, execution, reason: `the git commit could not run: ${error.message}`, cause: error });
  }
  const interrupted = result.aborted === true;
  if (result.confirmedDead === false) {
    throw new PromotionFailure(
      `${interrupted ? "interrupted" : "the git commit went past the deadline"}, and the death of git and the hooks was not confirmed: a live hook may be changing the tree. `
      + `Nothing was undone: the promotion state stayed in the tree of ${repoRoot}, and .git/index.lock may be left over. `
      + `Check the processes, then look at \`git status\` (${LOCK_HINT}); log at ${log}`,
      { dirtyTree: true, interrupted },
    );
  }
  if (result.code !== 0) {
    const why = interrupted ? "was interrupted" : result.timedOut ? "went past the deadline and was stopped" : `finished with code ${result.code} (hook refused or the commit failed)`;
    throw await failWithUndo({ git, repoRoot, checkedHead, execution, reason: `the git commit ${why}; log at ${log}`, interrupted });
  }

  const sha = (await git(["rev-parse", "--verify", "HEAD^{commit}"], { cwd: repoRoot })).trim();
  const parent = (await git(["rev-parse", "--verify", `${sha}^`], { cwd: repoRoot })).trim();
  if (parent !== checkedHead) {
    throw new PromotionFailure(`commit ${sha} does not come from ${checkedHead} (did a hook change the history?); nothing was undone, check the tree by hand`, { dirtyTree: true });
  }
  return { sha, tree: (await git(["rev-parse", "--verify", `${sha}^{tree}`], { cwd: repoRoot })).trim() };
}
