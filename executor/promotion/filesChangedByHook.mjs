// The files where the committed tree differs from the candidate the check proved (a hook rewrote something).
import { runGit } from "../worktrees/runGit.mjs";

/** @returns {Promise<string[]>} empty when the trees are equal */
export async function filesChangedByHook({ repoRoot, candidateTree, committedTree, git = runGit }) {
  if (candidateTree === committedTree) return [];
  const output = await git(["diff-tree", "-r", "--name-only", "-z", candidateTree, committedTree], { cwd: repoRoot });
  return output.split("\0").filter((filePath) => filePath !== "");
}
