// Reads the output of `git worktree list --porcelain`. Pure function.

/**
 * @param {string} text
 * @returns {{ folder: string, head: string|null, branch: string|null, detached: boolean, bare: boolean }[]}
 */
export function readWorktrees(text) {
  return text
    .split(/\r?\n\r?\n/)
    .map((block) => block.split(/\r?\n/).filter(Boolean))
    .filter((lines) => lines.length > 0)
    .map((lines) => {
      const worktree = { folder: "", head: null, branch: null, detached: false, bare: false };
      for (const line of lines) {
        if (line.startsWith("worktree ")) worktree.folder = line.slice("worktree ".length);
        else if (line.startsWith("HEAD ")) worktree.head = line.slice("HEAD ".length);
        else if (line.startsWith("branch ")) worktree.branch = line.slice("branch ".length).replace(/^refs\/heads\//, "");
        else if (line === "detached") worktree.detached = true;
        else if (line === "bare") worktree.bare = true;
      }
      return worktree;
    })
    .filter((worktree) => worktree.folder !== "");
}
