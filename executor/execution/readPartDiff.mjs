// Writes to a file the diff between two commits of the part (no color, no ext-diff and no textconv) and returns it. The file is the step's log.
import { writeFile } from "node:fs/promises";
import { runGit, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";

export async function readPartDiff({ folder, from, until, file }) {
  const diff = await runGit(["diff", "--no-color", "--no-ext-diff", "--no-textconv", from, until], { cwd: folder, timeoutMs: LONG_TIMEOUT_MS });
  await writeFile(file, diff);
  return diff;
}
