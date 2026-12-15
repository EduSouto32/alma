// Where a repository's executions live: <parent>/<repo>.executions, sibling of <repo>.worktrees. Pure function.
import path from "node:path";

/** @param {string} repoRoot */
export function executionsFolder(repoRoot) {
  const root = path.resolve(repoRoot);
  return path.join(path.dirname(root), `${path.basename(root)}.executions`);
}
