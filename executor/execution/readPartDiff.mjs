// Writes to a file the diff between two commits of the part (no color, no ext-diff and no textconv) and returns it. The file is the step's log.
import { writeFile } from "node:fs/promises";
import { runGit, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";

export async function readPartDiff({ pasta, de, ate, arquivo }) {
  const diff = await runGit(["diff", "--no-color", "--no-ext-diff", "--no-textconv", de, ate], { cwd: pasta, prazoEmMs: LONG_TIMEOUT_MS });
  await writeFile(arquivo, diff);
  return diff;
}
