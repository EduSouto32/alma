// Calls Gemini or OpenCode directly, with the same adapters as the executor: checks the request, separates the material and runs.
// The working folder (the record and, for public, the clone) lives outside the project; the clone is removed at the end and the record stays.
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { runOnAgy } from "../adapters/agy/runOnAgy.mjs";
import { PUBLIC_PROFILE } from "../adapters/opencode/opencodeProfiles.mjs";
import { runOnOpencode } from "../adapters/opencode/runOnOpencode.mjs";
import { attachUnrequestedFiles } from "../adapters/shared/attachUnrequestedFiles.mjs";
import { readFolderStatus } from "../adapters/shared/readFolderStatus.mjs";
import { clonePublicRepository } from "./clonePublicRepository.mjs";
import { checkOwnWorktree } from "./checkOwnWorktree.mjs";
import { CallError } from "./callError.mjs";
import { secretInTask } from "./secretInTask.mjs";
import { validateCall } from "./validateCall.mjs";

const ROLE_BY_MODE = Object.freeze({ read: "explore", public: "explore", implement: "mechanical" });
const ADAPTERS = Object.freeze({ gemini: runOnAgy, opencode: runOnOpencode });
const REMOVAL_OPTIONS = Object.freeze({ recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

/** What changed in the worktree goes in the result and in the error too: a failure in the middle leaves half-done work. */
async function implement({ run, changed }) {
  let response;
  try {
    response = await run();
  } catch (error) {
    await attachUnrequestedFiles(error, changed);
    throw error;
  }
  return { ...response, files: (await changed()).join(", ") };
}

/**
 * @param {{
 *   ia: string, mode: string, folder?: string, task: string, signal?: AbortSignal, tempFolder?: string,
 *   adapters?: Record<string, Function>, clone?: typeof clonePublicRepository,
 *   checkWorktree?: typeof checkOwnWorktree, readStatus?: typeof readFolderStatus
 * }} request folder is absolute
 * @returns {Promise<{ status: string, summary: string, pending: string, logFile: string, files: string }>}
 *   files: in implementation, what changed in the worktree; in reading, what changed without being asked
 * @throws {CallError} refused before running
 * @throws {import("../adapters/shared/adapterErrors.mjs").AdapterError} the AI did not return a usable response
 */
export async function callAi({
  ia, mode, folder, task, signal, tempFolder = tmpdir(),
  adapters = ADAPTERS, clone = clonePublicRepository,
  checkWorktree = checkOwnWorktree, readStatus = readFolderStatus,
}) {
  validateCall({ ia, mode, folder });
  if (task.trim() === "") throw new CallError("the task is empty");
  const secret = secretInTask(task);
  if (secret) throw new CallError(`the task looks like it contains a secret (${secret}): remove it before calling`);
  if (mode === "implement") await checkWorktree(folder);

  const workDir = await mkdtemp(path.join(tempFolder, "soul-agents-call-"));
  const logFile = path.join(workDir, "logFile.log");
  const part = { role: ROLE_BY_MODE[mode], task };
  if (mode !== "public") {
    const options = { folder, logFile, signal };
    if (mode === "implement") return implement({ run: () => adapters[ia](part, options), changed: async () => (await readStatus(folder)).split("\0").filter(Boolean) });
    const response = await adapters[ia](part, options);
    return { ...response, files: response.unrequestedFiles.join(", ") };
  }

  const material = path.join(workDir, "material");
  try {
    if (folder) await clone({ folder, destination: material });
    else await mkdir(material);
    // without a folder the material is an empty folder, which is not a repository: there is no status to compare
    const options = { folder: material, logFile, signal, profile: PUBLIC_PROFILE, ...(folder ? {} : { readStatus: async () => "" }) };
    const response = await adapters[ia](part, options);
    return { ...response, files: response.unrequestedFiles.join(", ") };
  } finally {
    await rm(material, REMOVAL_OPTIONS);
  }
}
