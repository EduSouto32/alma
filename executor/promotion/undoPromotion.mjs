// Undoes the commit attempt in the owner's tree without losing anything: saves the state (stash create + store) and only then
// reset --hard to the checked HEAD. If HEAD moved, it undoes nothing.
import { SOUL_AGENTS_IDENTITY } from "../worktrees/soulAgentsIdentity.mjs";
import { runGit, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";
import { readTreeChanges } from "./checkOwnerTree.mjs";

/**
 * @returns {Promise<{ desfeito: boolean, stash: string | null, nota: string }>}
 * @throws {Error} with `stash` on the property when the state had already been saved and the reset failed
 */
export async function undoPromotion({ raizDoRepo, headConferido, mensagemDoStash, git = runGit }) {
  const currentHead = (await git(["rev-parse", "--verify", "HEAD^{commit}"], { cwd: raizDoRepo })).trim();
  if (currentHead !== headConferido) {
    return { desfeito: false, stash: null, nota: `HEAD moved from ${headConferido} to ${currentHead}; nothing was undone, check the tree by hand` };
  }
  const stash = (await git([...SOUL_AGENTS_IDENTITY, "stash", "create", mensagemDoStash], { cwd: raizDoRepo, prazoEmMs: LONG_TIMEOUT_MS })).trim() || null;
  try {
    if (stash) await git([...SOUL_AGENTS_IDENTITY, "stash", "store", "-m", mensagemDoStash, stash], { cwd: raizDoRepo });
    await git(["reset", "--hard", headConferido], { cwd: raizDoRepo, prazoEmMs: LONG_TIMEOUT_MS });
  } catch (error) {
    error.stash = stash;
    throw error;
  }
  const leftovers = await readTreeChanges(git, raizDoRepo);
  const warning = leftovers.length > 0 ? `; files the hook created were left over:\n${leftovers.join("\n")}` : "";
  return { desfeito: true, stash, nota: `the tree went back to ${headConferido}${stash ? `; the previous state is in stash ${stash}` : ""}${warning}` };
}
