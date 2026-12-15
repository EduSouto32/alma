// Runs a read-mode part on OpenCode, in the private profile unless another is asked: checks that the role does not write, isolates XDG_CONFIG_HOME
// in an empty temporary folder deleted at the end, clears inherited OPENCODE_* variables, runs without a shell with stdin closed,
// reads the JSON response and points out what changed without being asked.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { attachUnrequestedFiles } from "../shared/attachUnrequestedFiles.mjs";
import { unrequestedFiles } from "../shared/unrequestedFiles.mjs";
import { readFolderStatus } from "../shared/readFolderStatus.mjs";
import { roleMode } from "../shared/roleMode.mjs";
import { runProcess } from "../shared/runProcess.mjs";
import { validateRecordOutsideFolder } from "../shared/validateRecordOutsideFolder.mjs";
import { OpencodeFreeLimitError, OpencodeNotFoundError, OpencodeWriteRoleError } from "./opencodeErrors.mjs";
import { parseOutput } from "./parseOutput.mjs";
import { findOpencode } from "./findOpencode.mjs";
import { buildEnvironment } from "./buildEnvironment.mjs";
import { buildArguments } from "./buildArguments.mjs";
import { buildOpencodePrompt } from "./buildOpencodePrompt.mjs";
import { PRIVATE_PROFILE } from "./opencodeProfiles.mjs";
import { READ_TIMEOUT_MS } from "../shared/timeouts.mjs";

const FREE_QUOTA_EXHAUSTED = "Free usage limit reached";
// On Windows an antivirus or indexer may hold the folder for a moment: it tries again before giving up.
const REMOVAL_OPTIONS = Object.freeze({ recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

/**
 * @param {{ role: string, task: string, done: string, startPaths?: string[], files?: string[] }} part
 * @param {{
 *   folder: string, logFile: string, timeoutMs?: number, command?: string, signal?: AbortSignal,
 *   processRunner?: typeof runProcess, readStatus?: (folder: string) => Promise<string>,
 *   locate?: typeof findOpencode, baseEnv?: NodeJS.ProcessEnv,
 *   profile?: import("./opencodeProfiles.mjs").OpencodeProfile,
 * }} options folder is where OpenCode reads; logFile stays outside it and keeps the full output
 * @returns {Promise<{ mode: "read", status: string, summary: string, pending: string, logFile: string, unrequestedFiles: string[] }>}
 * @throws {OpencodeWriteRoleError | OpencodeNotFoundError | import("../shared/adapterErrors.mjs").AdapterError}
 */
export async function runOnOpencode(part, {
  folder, logFile, timeoutMs = READ_TIMEOUT_MS, command, signal,
  processRunner = runProcess, readStatus = readFolderStatus,
  locate = findOpencode, baseEnv = process.env, profile = PRIVATE_PROFILE,
}) {
  const mode = roleMode(part.role);
  if (mode !== "read") throw new OpencodeWriteRoleError(part.role);
  validateRecordOutsideFolder(logFile, folder, "opencode");

  const args = buildArguments({ prompt: buildOpencodePrompt(part, profile), profile });
  const executable = command ?? locate();
  if (!executable) throw new OpencodeNotFoundError();

  const statusBefore = await readStatus(folder);
  const configFolder = await mkdtemp(path.join(tmpdir(), "soul-agents-opencode-config-"));
  let output;
  const giveUp = new AbortController();
  let stderrTail = "";
  const onStderr = (chunk) => {
    stderrTail += chunk;
    if (stderrTail.includes(FREE_QUOTA_EXHAUSTED)) giveUp.abort();
    stderrTail = stderrTail.slice(-FREE_QUOTA_EXHAUSTED.length); // the message can arrive split across two chunks
  };
  try {
    const environment = buildEnvironment({ folder, configFolder, baseEnv, profile });
    output = await processRunner({ command: executable, args, cwd: folder, timeoutMs, logFile, env: environment, onStderr, signal: signal ? AbortSignal.any([signal, giveUp.signal]) : giveUp.signal });
  } finally {
    await rm(configFolder, REMOVAL_OPTIONS);
  }

  // OpenCode's permissions are configuration only (no system sandbox): what changed without being asked goes in the result and in the error.
  const changed = async () => unrequestedFiles(statusBefore, await readStatus(folder));
  let response;
  try {
    if (giveUp.signal.aborted && output.code !== 0) throw new OpencodeFreeLimitError(logFile);
    response = parseOutput(output, { logFile, timeoutMs });
  } catch (error) {
    await attachUnrequestedFiles(error, changed);
    throw error;
  }
  return { mode, ...response, logFile, unrequestedFiles: await changed() };
}
