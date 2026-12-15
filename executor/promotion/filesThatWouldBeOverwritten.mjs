// The paths the new tree brings and that already exist on disk without being tracked at HEAD (usually a file ignored
// by .gitignore): `read-tree -u` would overwrite them silently. Covers a file in place of a folder and a folder in place of a file.
import { lstat } from "node:fs/promises";
import path from "node:path";
import { runGit } from "../worktrees/runGit.mjs";

async function diskKind(filePath) {
  try {
    return (await lstat(filePath)).isDirectory() ? "folder" : "file";
  } catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return null;
    throw error;
  }
}

/** Tracked at HEAD (index == HEAD, the tree is clean): the path itself or something inside it. `icase` covers Windows. */
async function isTracked(git, raizDoRepo, filePath) {
  const output = await git(["ls-files", "-z", "--", `:(icase,literal)${filePath}`], { cwd: raizDoRepo });
  return output !== "";
}

/** The paths to check: each file that comes in and the folders above it. */
function pathsInvolved(file) {
  const segments = file.split("/");
  return segments.map((_, index) => segments.slice(0, index + 1).join("/"));
}

/** @returns {Promise<string[]>} empty when nothing would be overwritten */
export async function filesThatWouldBeOverwritten({ raizDoRepo, head, arvore, git = runGit }) {
  const output = await git(["diff-tree", "-r", "--name-only", "--diff-filter=A", "-z", head, arvore], { cwd: raizDoRepo });
  const entering = output.split("\0").filter((filePath) => filePath !== "");
  const conflicts = new Set();
  const seen = new Map();
  for (const file of entering) {
    for (const filePath of pathsInvolved(file)) {
      if (!seen.has(filePath)) {
        const kind = await diskKind(path.join(raizDoRepo, filePath));
        // a folder in the path of an incoming file is normal; but the file itself, or a file in place of a folder, is not
        const bothers = kind === "file" || (kind === "folder" && filePath === file);
        seen.set(filePath, bothers && !(await isTracked(git, raizDoRepo, filePath)));
      }
      if (seen.get(filePath)) conflicts.add(filePath);
    }
  }
  return [...conflicts];
}
