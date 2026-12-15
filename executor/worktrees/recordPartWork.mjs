// Records what the part did in its worktree: checks scope, secrets and modes of everything that changed since the base
// (what the agent already committed and what was left loose). Then writes the index tree as a single soul-agents commit, a
// direct child of the base, and moves the part's branch to it: the agent's commits never enter the integration, so a
// secret committed and deleted later does not reach its history.
//
// Scope: the comparison with `files` ignores case ("A.ts" and "a.ts" are the same file), as in the plan,
// because the owner works on Windows.
//
// Hooks: the commit goes through commit-tree, which does not run hooks. It is an intermediate executor commit, on a
// temporary branch (soul-agents/<execution>/<part>); the hooks and the full check run when the integration is promoted to the
// real branch.
import { looksLikeSecretFile } from "../plan/secretFile.mjs";
import { pathCovers, normalizePath } from "../plan/partPath.mjs";
import { PartOutOfScopeError } from "./partOutOfScopeError.mjs";
import { WorktreeError } from "./worktreeError.mjs";
import { runGit, LONG_TIMEOUT_MS } from "./runGit.mjs";
import { SOUL_AGENTS_EMAIL, SOUL_AGENTS_IDENTITY } from "./soulAgentsIdentity.mjs";
import { readDiffChanges } from "./readDiffChanges.mjs";

const SYMLINK_MODE = "120000";
const NESTED_REPOSITORY_MODE = "160000";

function checkScope(changes, files) {
  const paths = [...new Set(changes.map((change) => change.filePath))];
  return {
    outOfScope: paths.filter((filePath) => !files.some((item) => pathCovers(item, filePath))),
    secrets: paths.filter((filePath) => looksLikeSecretFile(normalizePath(filePath))),
    forbiddenModes: changes
      .filter(({ newMode }) => newMode === SYMLINK_MODE || newMode === NESTED_REPOSITORY_MODE)
      .map(({ filePath }) => filePath),
  };
}

/** Moves the worktree branch (HEAD) to the commit, only if it is still where it was read. */
const moveBranch = (git, folder, newSha, oldSha, reason) => git(["update-ref", "-m", reason, "HEAD", newSha, oldSha], { cwd: folder });

/**
 * @param {{ folder: string, base: string, files: string[], message: string, git?: typeof runGit }} data
 *   base: the SHA the part left from; everything that changed since then is checked
 * @returns {Promise<{ committed: false, alreadyRecorded: boolean, sha: string } | { committed: true, sha: string, filePaths: string[] }>}
 *   with no new commit, `sha` is where the part is: the base (nothing changed since it) or the commit that was already recorded (`alreadyRecorded`)
 * @throws {PartOutOfScopeError}
 */
export async function recordPartWork({ folder, base, files, message, git = runGit }) {
  if (typeof message !== "string" || message.trim() === "") throw new WorktreeError("provide the commit message");
  if (typeof base !== "string" || base.trim() === "") throw new WorktreeError("provide the part base (SHA)");

  // The index receives everything (committed, loose and untracked), so a diff against the base sees the whole set.
  await git(["add", "--all"], { cwd: folder, timeoutMs: LONG_TIMEOUT_MS });
  const sinceBase = readDiffChanges(await git(["diff", "--cached", "--raw", "-z", "--no-renames", base], { cwd: folder }));
  const problems = checkScope(sinceBase, files);
  if (Object.values(problems).some((list) => list.length > 0)) {
    await git(["reset", "--quiet"], { cwd: folder }); // does not leave what was refused in the index
    throw new PartOutOfScopeError(problems);
  }

  const tree = (await git(["write-tree"], { cwd: folder })).trim();
  const [baseTree, headTree, headLine] = await Promise.all([
    git(["rev-parse", `${base}^{tree}`], { cwd: folder }),
    git(["rev-parse", "HEAD^{tree}"], { cwd: folder }),
    git(["log", "-1", "--format=%ae %P", "HEAD"], { cwd: folder }),
  ]).then((outputs) => outputs.map((output) => output.trim()));
  const oldHead = (await git(["rev-parse", "HEAD"], { cwd: folder })).trim();
  const resolvedBase = (await git(["rev-parse", "--verify", `${base}^{commit}`], { cwd: folder })).trim();

  if (tree === baseTree) {
    if (oldHead !== resolvedBase) await moveBranch(git, folder, resolvedBase, oldHead, "soul-agents: part without changes, back to the base");
    return { committed: false, alreadyRecorded: false, sha: resolvedBase };
  }
  const [headAuthor, ...headParents] = headLine.split(" ");
  if (tree === headTree && headAuthor === SOUL_AGENTS_EMAIL && headParents.join() === resolvedBase) {
    return { committed: false, alreadyRecorded: true, sha: oldHead };
  }

  const sha = (await git([...SOUL_AGENTS_IDENTITY, "commit-tree", tree, "-p", resolvedBase, "-m", message], { cwd: folder })).trim();
  await moveBranch(git, folder, sha, oldHead, message);
  return { committed: true, sha, filePaths: sinceBase.map(({ filePath }) => filePath) };
}
