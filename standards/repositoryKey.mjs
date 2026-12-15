// A project's memory key is the name of the main repository folder; all of its worktrees share it.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { basename, dirname } from "node:path";

const withoutTrailingSlash = (path) => path.trim().replaceAll("\\", "/").replace(/\/+$/, "");

/**
 * The key from the `git-common-dir`, or null when it does not give a usable repository name:
 * empty, drive root, submodule (inside `.git/modules`). A bare repository uses the name without `.git`. Pure function.
 */
export function commonPathKey(common) {
  const path = withoutTrailingSlash(common);
  if (path === "" || path.includes("/.git/modules/")) return null;
  const name = basename(path) === ".git" ? basename(dirname(path)) : basename(path).replace(/\.git$/, "");
  return /^[^/\\:]+$/.test(name) && name !== "." && name !== ".." ? name : null;
}

/**
 * The main repository of `folder` (its key and path), or null when the folder does not exist, is not in a git repository or
 * the repository does not give a key. Git missing, old or failing with another error rises as an exception
 * (it is not "no key"). In a worktree, it is the main repository, not the worktree.
 * @returns {{ chave: string, caminho: string } | null}
 */
export function mainRepositoryOf(folder, executable = "git") {
  if (!existsSync(folder)) return null;
  try {
    const common = execFileSync(executable, ["-C", folder, "rev-parse", "--path-format=absolute", "--git-common-dir"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, LC_ALL: "C" },
    });
    const key = commonPathKey(common);
    if (key === null) return null;
    const path = withoutTrailingSlash(common);
    return { chave: key, caminho: basename(path) === ".git" ? dirname(path) : path };
  } catch (error) {
    if (/not a git repository/i.test(String(error.stderr))) return null;
    const reason = error.code === "ENOENT" ? "git not found" : String(error.stderr || error.message).trim();
    throw new Error(`could not query git in ${folder}: ${reason}`);
  }
}

/** Only the key of `mainRepositoryOf`: the name of the main repository folder, or null. */
export function repositoryKey(folder, executable = "git") {
  return mainRepositoryOf(folder, executable)?.chave ?? null;
}
