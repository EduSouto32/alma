// The Claude adapter for a plan part: same signature and return as runOnAgy, so the executor
// can swap one for the other. It builds the prompt, runs the agent through claude, validates the response against the part's schema and,
// in read mode, points out what changed without being asked (the "default" mode with Bash only for the check already limits it, but the check stays).
import { claudeTools } from "../../agents/forClaude.mjs";
import { attachUnrequestedFiles } from "../shared/attachUnrequestedFiles.mjs";
import { unrequestedFiles } from "../shared/unrequestedFiles.mjs";
import { AdapterResponseError } from "../shared/adapterErrors.mjs";
import { RESPONSE_SCHEMA, invalidResponseReason } from "../shared/responseSchema.mjs";
import { readFolderStatus } from "../shared/readFolderStatus.mjs";
import { roleMode } from "../shared/roleMode.mjs";
import { buildPrompt } from "../shared/buildPrompt.mjs";
import { buildClaudeNotice } from "./claudeNotice.mjs";
import { buildPermissionRules } from "./buildPermissionRules.mjs";
import { WRITE_TIMEOUT_MS, READ_TIMEOUT_MS } from "../shared/timeouts.mjs";
import { runClaudeWithSchema } from "./runClaudeWithSchema.mjs";

/**
 * @param {{ agent: import("../../agents/validateAgent.mjs").Agent, check?: string, standardPath: string }} config
 * @throws {import("./claudeErrors.mjs").ClaudeInvalidCheckError} if the agent has a terminal and the check does not serve as a rule
 *   the agent that runs the parts; check is the exact command it may run (if it has a terminal); standardPath is the soulAgents CLAUDE.md
 * @returns {(
 *   part: { role: string, task: string, done: string, startPaths?: string[], files?: string[] },
 *   options: { folder: string, logFile: string, timeoutMs?: number, command?: string, signal?: AbortSignal,
 *             processRunner?: Function, readStatus?: (folder: string) => Promise<string> },
 * ) => Promise<{ mode: string, status: string, summary: string, pending: string, logFile: string, unrequestedFiles: string[] }>}
 */
export function createClaudeAdapter({ agent, check, standardPath }) {
  buildPermissionRules({ tools: claudeTools(agent), check }); // an invalid check fails already here, not at the first part
  const hasTerminal = agent.tools.includes("terminal");
  const notice = buildClaudeNotice({ hasTerminal, check });

  return async function runOnClaude(part, {
    folder, logFile, timeoutMs, command, signal, processRunner, readStatus = readFolderStatus,
  }) {
    const mode = roleMode(part.role);
    const deadline = timeoutMs ?? (mode === "read" ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS);
    const statusBefore = mode === "read" ? await readStatus(folder) : null;
    const changed = async () => (mode === "read" ? unrequestedFiles(statusBefore, await readStatus(folder)) : []);

    let response;
    try {
      const { structuredOutput } = await runClaudeWithSchema(
        { agent, prompt: buildPrompt(part, mode, notice), schema: RESPONSE_SCHEMA, check, standardPath },
        { folder, logFile, timeoutMs: deadline, command, signal, processRunner },
      );
      const reason = invalidResponseReason(structuredOutput);
      if (reason) throw new AdapterResponseError("claude", reason, logFile);
      response = { status: structuredOutput.status, summary: structuredOutput.summary, pending: structuredOutput.pending };
    } catch (error) {
      await attachUnrequestedFiles(error, changed);
      throw error;
    }
    return { mode, ...response, logFile, unrequestedFiles: await changed() };
  };
}
