// The low level of the Claude adapter: runs an agent with a prompt and a JSON schema and returns the structured_output.
// The prompt goes through stdin (it has no line cap). Whoever calls it validates the structured_output against its schema:
// the review and the part adapter use this function. The log stays OUTSIDE the folder, where the agent reads, writes and the diff sees it.
import { READ_TIMEOUT_MS } from "../shared/timeouts.mjs";
import { runProcess } from "../shared/runProcess.mjs";
import { validateRecordOutsideFolder } from "../shared/validateRecordOutsideFolder.mjs";
import { parseClaudeOutput } from "./parseClaudeOutput.mjs";
import { buildClaudeArguments } from "./buildClaudeArguments.mjs";

/**
 * @param {{ agente: import("../../agents/validateAgent.mjs").Agente, prompt: string, esquema: object, check?: string, caminhoDoPadrao: string }} request
 * @param {{ pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal, executarProcesso?: typeof runProcess }} options
 * @returns {Promise<{ structuredOutput: object, permissionDenials: object[], custoEmUsd: number | null }>}
 * @throws {import("../shared/adapterErrors.mjs").AdapterError} deadline, output, response, failure (is_error), large prompt, log inside the folder or invalid check
 */
export async function runClaudeWithSchema(
  { agente, prompt, esquema, check, caminhoDoPadrao },
  { pasta, registro, prazoEmMs = READ_TIMEOUT_MS, comando = "claude", sinal, executarProcesso = runProcess },
) {
  validateRecordOutsideFolder(registro, pasta, "claude");
  const args = buildClaudeArguments({ agente, esquema, caminhoDoPadrao, check });
  const output = await executarProcesso({ comando, argumentos: args, cwd: pasta, prazoEmMs, registro, entrada: prompt, sinal });
  return parseClaudeOutput(output, { registro, prazoEmMs });
}
