// Where a repository's executions live: <parent>/<repo>.execucoes, sibling of <repo>.worktrees. Pure function.
import path from "node:path";

/** @param {string} raizDoRepo */
export function executionsFolder(raizDoRepo) {
  const root = path.resolve(raizDoRepo);
  return path.join(path.dirname(root), `${path.basename(root)}.execucoes`);
}
