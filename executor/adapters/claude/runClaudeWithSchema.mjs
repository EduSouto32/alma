// The low level of the Claude adapter: runs an agent with a prompt and a JSON schema and returns the structured_output.
// The prompt goes through stdin (it has no line cap). Whoever calls it validates the structured_output against its schema:
// the review and the part adapter use this function. The log stays OUTSIDE the folder, where the agent reads, writes and the diff sees it.
import { READ_TIMEOUT_MS } from "../shared/timeouts.mjs";
import { runProcess } from "../shared/runProcess.mjs";
import { validateRecordOutsideFolder } from "../shared/validateRecordOutsideFolder.mjs";
import { parseClaudeOutput } from "./parseClaudeOutput.mjs";
import { buildClaudeArguments } from "./buildClaudeArguments.mjs";

/**
 * @param {{ agent: import("../../agents/validateAgent.mjs").Agent, prompt: string, schema: object, check?: string, standardPath: string }} request
 * @param {{ folder: string, logFile: string, timeoutMs?: number, command?: string, signal?: AbortSignal, processRunner?: typeof runProcess }} options
 * @returns {Promise<{ structuredOutput: object, permissionDenials: object[], costUsd: number | null }>}
 * @throws {import("../shared/adapterErrors.mjs").AdapterError} deadline, output, response, failure (is_error), large prompt, log inside the folder or invalid check
 */
export async function runClaudeWithSchema(
  { agent, prompt, schema, check, standardPath },
  { folder, logFile, timeoutMs = READ_TIMEOUT_MS, command = "claude", signal, processRunner = runProcess },
) {
  validateRecordOutsideFolder(logFile, folder, "claude");
  const args = buildClaudeArguments({ agent, schema, standardPath, check });
  const output = await processRunner({ command, args, cwd: folder, timeoutMs, logFile, input: prompt, signal });
  return parseClaudeOutput(output, { logFile, timeoutMs });
}
