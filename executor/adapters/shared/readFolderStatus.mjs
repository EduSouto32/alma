// The folder's `git status --porcelain=v1 -z`, with each new file listed. It is runOnAgy's default reader.
// -z does not escape accents or spaces in paths.
import { runGit } from "../../worktrees/runGit.mjs";

/** @param {string} folder @returns {Promise<string>} */
export function readFolderStatus(folder) {
  return runGit(["status", "--porcelain=v1", "-z", "--untracked-files=all"], { cwd: folder });
}
