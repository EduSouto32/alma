// Whoever implements works in their own worktree, never in the owner's main checkout.
import path from "node:path";
import { runGit } from "../worktrees/runGit.mjs";
import { CallError } from "./callError.mjs";

/** @param {string} folder @param {typeof runGit} [git] @throws {CallError} */
export async function checkOwnWorktree(folder, git = runGit) {
  const output = await git(["rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir"], { cwd: folder });
  const [ownGitDir, commonDir] = output.trim().split(/\r?\n/).map((p) => path.resolve(p));
  if (ownGitDir === commonDir) {
    throw new CallError(`${folder} is the main checkout: the implementacao mode only runs in its own worktree (git worktree add)`);
  }
}
