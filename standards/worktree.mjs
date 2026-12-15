// soul-agents is only installed and synced from the main folder of the repository. Running from a worktree, every account would start
// pointing to it, and everything would break when the worktree was deleted (including the hook that fixes the rest).
import { lstatSync } from "node:fs";
import { join } from "node:path";

/** In a worktree, `.git` is a file that points to the main repository; in the main folder, it is a folder. */
export function isWorktree(folder) {
  try {
    return lstatSync(join(folder, ".git")).isFile();
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}
