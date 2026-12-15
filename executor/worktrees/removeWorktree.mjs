// Removes a part's worktree without losing work: refuses uncommitted changes and a commit that would be left without another reference. No force option.
// Ignored files (.gitignore) do not block: they are regenerable artifacts, like node_modules; the part's delivery is committed.
// The ignored files that go away with the worktree are returned, for the executor to record.
import { realpath, rmdir } from "node:fs/promises";
import path from "node:path";
import { sameFolder } from "./compareFolders.mjs";
import { WorktreeError } from "./worktreeError.mjs";
import { runGit, LONG_TIMEOUT_MS } from "./runGit.mjs";
import { readStatus } from "./readStatus.mjs";
import { listSoulAgentsWorktrees } from "./listSoulAgentsWorktrees.mjs";
import { worktreeLocation } from "./worktreeLocation.mjs";
import { resolveBase } from "./resolveBase.mjs";

async function removeFolderIfEmpty(folder) {
  try {
    await rmdir(folder);
  } catch (error) {
    if (error.code !== "ENOTEMPTY" && error.code !== "ENOENT") throw error;
  }
}

/** The real path of the folder (resolves junction and 8.3 name); null when it does not exist. */
async function realFolder(folder) {
  try {
    return await realpath(folder);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

/** @returns {Promise<{ ignorados: string[] }>} the ignored files that were deleted along with it */
export async function removeWorktree({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa, base, git = runGit }) {
  const { pasta: folder, branch } = worktreeLocation({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa });
  const baseSha = await resolveBase({ raizDoRepo, base, git });

  const existing = await listSoulAgentsWorktrees({ raizDoRepo, git });
  const target = existing.find((worktree) => worktree.branch === branch);
  if (!target) throw new WorktreeError(`there is no worktree for branch ${branch}`);
  const targetFolder = await realFolder(target.pasta);
  if (targetFolder === null) throw new WorktreeError(`the folder ${target.pasta} does not exist; run \`git worktree prune\` by hand`);
  const contractFolder = await realFolder(folder);
  if (contractFolder === null || !sameFolder(targetFolder, contractFolder)) {
    throw new WorktreeError(`branch ${branch} is in worktree ${target.pasta}, not in ${folder}; remove it by hand`);
  }

  const output = await git(["status", "--porcelain", "--ignored", "--untracked-files=all", "--ignore-submodules=none"], { cwd: target.pasta, prazoEmMs: LONG_TIMEOUT_MS });
  const { mudancas: changes, ignorados } = readStatus(output);
  if (changes.length > 0) {
    throw new WorktreeError(`worktree ${target.pasta} has uncommitted changes:\n${changes.join("\n")}`);
  }

  const branchSha = (await git(["rev-parse", "--verify", "--end-of-options", `refs/heads/${branch}^{commit}`], { cwd: raizDoRepo })).trim();
  const moreCommits = Number((await git(["rev-list", "--count", `${baseSha}..${branchSha}`], { cwd: raizDoRepo })).trim());
  if (moreCommits > 0) {
    throw new WorktreeError(`branch ${branch} has ${moreCommits} commit(s) that are not in ${base}`);
  }
  const containedIn = (await git(["for-each-ref", "--contains", branchSha, "--format=%(refname)", "refs/heads", "refs/tags", "refs/remotes"], { cwd: raizDoRepo }))
    .split(/\r?\n/)
    .filter((reference) => reference !== "" && reference !== `refs/heads/${branch}`);
  if (containedIn.length === 0) {
    throw new WorktreeError(`the commit of branch ${branch} is not in any other reference; deleting the branch would lose it`);
  }

  await git(["worktree", "remove", target.pasta], { cwd: raizDoRepo, prazoEmMs: LONG_TIMEOUT_MS });
  await git(["update-ref", "-d", `refs/heads/${branch}`, branchSha], { cwd: raizDoRepo });
  await removeFolderIfEmpty(path.dirname(folder));
  return { ignorados };
}
