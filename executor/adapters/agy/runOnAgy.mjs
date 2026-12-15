// Runs a plan part on Gemini through agy: builds the prompt and the arguments, runs, reads the output and, in read mode, points out what changed without being asked.
// The log (and the schema next to it) is unique per part and per attempt: whoever calls gives a new path on each run,
// because the previous log is overwritten. It stays OUTSIDE the part's folder, where Gemini reads, writes and the diff sees it.
import { writeFile } from "node:fs/promises";
import { PINNED_NOTICE } from "./pinnedNotice.mjs";
import { attachUnrequestedFiles } from "../shared/attachUnrequestedFiles.mjs";
import { unrequestedFiles } from "../shared/unrequestedFiles.mjs";
import { RESPONSE_SCHEMA } from "../shared/responseSchema.mjs";
import { parseOutput } from "./parseOutput.mjs";
import { readFolderStatus } from "../shared/readFolderStatus.mjs";
import { buildArguments } from "./buildArguments.mjs";
import { buildPrompt } from "../shared/buildPrompt.mjs";
import { roleMode } from "../shared/roleMode.mjs";
import { WRITE_TIMEOUT_MS, READ_TIMEOUT_MS } from "../shared/timeouts.mjs";
import { runProcess } from "../shared/runProcess.mjs";
import { validateRecordOutsideFolder } from "../shared/validateRecordOutsideFolder.mjs";

/**
 * @param {{ role: string, task: string, done: string, startPaths?: string[], files?: string[] }} part
 * @param {{
 *   folder: string, logFile: string, timeoutMs?: number, command?: string, signal?: AbortSignal,
 *   processRunner?: typeof runProcess, readStatus?: (folder: string) => Promise<string>
 * }} options folder is where Gemini works; logFile is the file with the full output (the schema goes next to it, in <logFile>.schema.json)
 * @returns {Promise<{ mode: string, status: string, summary: string, pending: string, logFile: string, unrequestedFiles: string[] }>}
 * @throws {AdapterTimeoutError | AdapterOutputError | AdapterResponseError}
 */
export async function runOnAgy(part, {
  folder, logFile, timeoutMs, command = "agy", signal,
  processRunner = runProcess, readStatus = readFolderStatus,
}) {
  const mode = roleMode(part.role);
  const deadline = timeoutMs ?? (mode === "read" ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS);
  validateRecordOutsideFolder(logFile, folder, "agy");
  const schemaFile = `${logFile}.schema.json`;
  await writeFile(schemaFile, JSON.stringify(RESPONSE_SCHEMA));

  const args = buildArguments({ prompt: buildPrompt(part, mode, PINNED_NOTICE), mode, schemaFile });
  const statusBefore = mode === "read" ? await readStatus(folder) : null;

  const output = await processRunner({ command, args, cwd: folder, timeoutMs: deadline, logFile, signal });

  // In read mode the --mode plan does not prevent writes: what changed without being asked goes in the result and also in the error, if agy failed.
  const changed = async () => (mode === "read" ? unrequestedFiles(statusBefore, await readStatus(folder)) : []);
  let response;
  try {
    response = parseOutput(output, { logFile, timeoutMs: deadline });
  } catch (error) {
    await attachUnrequestedFiles(error, changed);
    throw error;
  }
  return { mode, ...response, logFile, unrequestedFiles: await changed() };
}
