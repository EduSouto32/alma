// Public-mode material: a new clone, taken from GitHub without a credential. The local folder never goes, because it may have ignored files
// or unpublished changes. Only a 200 from the API, also without a credential, proves the repository is public.
import path from "node:path";
import { GitError } from "../worktrees/gitError.mjs";
import { runGit, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";
import { CallError } from "./callError.mjs";
import { githubRepository } from "./githubRepository.mjs";

const API_TIMEOUT_MS = 30_000;

async function originUrl(folder, git) {
  try {
    return await git(["remote", "get-url", "origin"], { cwd: folder });
  } catch (error) {
    if (error instanceof GitError) throw new CallError(`public mode refused: ${folder} has no origin remote`, { cause: error });
    throw error;
  }
}

/**
 * @param {{ folder: string, destination: string, git?: typeof runGit, search?: typeof fetch }} input
 * @throws {CallError} if it cannot be proven that the repository is public
 */
export async function clonePublicRepository({ folder, destination, git = runGit, search = fetch }) {
  const target = githubRepository(await originUrl(folder, git));
  if (!target) throw new CallError("public mode refused: the origin remote is not on github.com");

  const fullName = `${target.owner}/${target.repository}`;
  let status;
  try {
    const response = await search(`https://api.github.com/repos/${fullName}`, { method: "HEAD", signal: AbortSignal.timeout(API_TIMEOUT_MS) });
    status = response.status;
  } catch (error) {
    throw new CallError(`public mode refused: the GitHub API did not respond (${error.message})`, { cause: error });
  }
  if (status !== 200) throw new CallError(`public mode refused: the GitHub API answered ${status} without a credential, and only 200 proves the repository is public`);

  // outside the project: its local configuration (an insteadOf, for example) could swap the address the API proved to be public
  await git(["-c", "credential.helper=", "clone", "-q", "--depth", "1", `https://github.com/${fullName}.git`, destination], { cwd: path.dirname(destination), timeoutMs: LONG_TIMEOUT_MS });
}
