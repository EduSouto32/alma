// Undoes the commit attempt in the owner's tree without losing anything: saves the state (stash create + store) and only then
// reset --hard to the checked HEAD. If HEAD moved, it undoes nothing.
import { SOUL_AGENTS_IDENTITY } from "../worktrees/soulAgentsIdentity.mjs";
import { runGit, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";
import { readTreeChanges } from "./checkOwnerTree.mjs";

/**
 * @returns {Promise<{ undone: boolean, stash: string | null, note: string }>}
 * @throws {Error} with `stash` on the property when the state had already been saved and the reset failed
 */
export async function undoPromotion({ repoRoot, checkedHead, stashMessage, git = runGit }) {
  const currentHead = (await git(["rev-parse", "--verify", "HEAD^{commit}"], { cwd: repoRoot })).trim();
  if (currentHead !== checkedHead) {
    return { undone: false, stash: null, note: `HEAD moved from ${checkedHead} to ${currentHead}; nothing was undone, check the tree by hand` };
  }
  const stash = (await git([...SOUL_AGENTS_IDENTITY, "stash", "create", stashMessage], { cwd: repoRoot, timeoutMs: LONG_TIMEOUT_MS })).trim() || null;
  try {
    if (stash) await git([...SOUL_AGENTS_IDENTITY, "stash", "store", "-m", stashMessage, stash], { cwd: repoRoot });
    await git(["reset", "--hard", checkedHead], { cwd: repoRoot, timeoutMs: LONG_TIMEOUT_MS });
  } catch (error) {
    error.stash = stash;
    throw error;
  }
  const leftovers = await readTreeChanges(git, repoRoot);
  const warning = leftovers.length > 0 ? `; files the hook created were left over:\n${leftovers.join("\n")}` : "";
  return { undone: true, stash, note: `the tree went back to ${checkedHead}${stash ? `; the previous state is in stash ${stash}` : ""}${warning}` };
}
