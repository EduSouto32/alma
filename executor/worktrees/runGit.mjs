// Runs git with execFile and arguments as a list (never through a shell), without inheriting GIT_DIR and the like, without prompts and with a deadline.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { GitError } from "./gitError.mjs";

const execute = promisify(execFile);
export const SHORT_TIMEOUT_MS = 60_000;
export const LONG_TIMEOUT_MS = 600_000;
const GIT_REDIRECTING_VARIABLES = [
  "GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR",
  "GIT_OBJECT_DIRECTORY", "GIT_PREFIX", "GIT_ALTERNATE_OBJECT_DIRECTORIES",
];
// an inherited identity would override the `-c user.name` of the soulAgents commits
const IDENTITY_VARIABLES = [
  "GIT_AUTHOR_NAME", "GIT_AUTHOR_EMAIL", "GIT_AUTHOR_DATE",
  "GIT_COMMITTER_NAME", "GIT_COMMITTER_EMAIL", "GIT_COMMITTER_DATE",
];

/** `comIdentidadeDoDono` keeps GIT_AUTHOR_* and GIT_COMMITTER_*: the commit in the owner's tree uses the owner's identity. */
export function gitEnvironment({ comIdentidadeDoDono = false } = {}) {
  const environment = { ...process.env, GIT_TERMINAL_PROMPT: "0" };
  for (const name of GIT_REDIRECTING_VARIABLES) delete environment[name];
  if (!comIdentidadeDoDono) for (const name of IDENTITY_VARIABLES) delete environment[name];
  return environment;
}

/**
 * @param {string[]} args
 * @param {{ cwd: string, prazoEmMs?: number }} opcoes
 * @returns {Promise<string>} the standard output
 */
export async function runGit(args, { cwd, prazoEmMs = SHORT_TIMEOUT_MS }) {
  try {
    const { stdout } = await execute("git", args, {
      cwd,
      env: gitEnvironment(),
      timeout: prazoEmMs,
      windowsHide: true,
      maxBuffer: 16 * 1024 * 1024,
    });
    return stdout;
  } catch (error) {
    const detail = (error.stderr ?? "").trim() || error.message;
    throw new GitError(`git ${args.join(" ")} failed in ${cwd}: ${detail}`, { cause: error });
  }
}
