// Returns the part's worktree to the recorded commit: removes what the check or a process left behind, so it does not enter the fix's commit
// nor count as "out of scope". Only in the part's worktree; `clean` without -x, so what .gitignore covers stays.
import { runGit, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";

export async function revertToRecorded({ folder, sha }) {
  await runGit(["reset", "--hard", "--quiet", sha], { cwd: folder, timeoutMs: LONG_TIMEOUT_MS });
  await runGit(["clean", "-fd", "--quiet"], { cwd: folder, timeoutMs: LONG_TIMEOUT_MS });
}
