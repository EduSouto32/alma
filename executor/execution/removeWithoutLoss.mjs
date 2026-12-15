// Removes the worktree of a part that already finished well. If removeWorktree refuses (loose change, commit with no other
// reference), the worktree stays and the reason comes back as a note for the record: the work is already in the integration.
import { removeWorktree } from "../worktrees/removeWorktree.mjs";

/** @returns {Promise<string | null>} note if the worktree stayed; null if it was removed */
export async function removeWithoutLoss(data) {
  try {
    await removeWorktree(data);
    return null;
  } catch (error) {
    return `worktree kept for inspection: ${error.message}`;
  }
}
