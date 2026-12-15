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
 * @param {{ agente: import("../../agents/validateAgent.mjs").Agente, check?: string, caminhoDoPadrao: string }} config
 * @throws {import("./claudeErrors.mjs").ClaudeInvalidCheckError} if the agent has a terminal and the check does not serve as a rule
 *   the agent that runs the parts; check is the exact command it may run (if it has a terminal); caminhoDoPadrao is the soulAgents CLAUDE.md
 * @returns {(
 *   part: { papel: string, tarefa: string, pronto: string, partida?: string[], arquivos?: string[] },
 *   options: { pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal,
 *             executarProcesso?: Function, readStatus?: (pasta: string) => Promise<string> },
 * ) => Promise<{ modo: string, status: string, resumo: string, pendente: string, registro: string, unrequestedFiles: string[] }>}
 */
export function createClaudeAdapter({ agente, check, caminhoDoPadrao }) {
  buildPermissionRules({ ferramentas: claudeTools(agente), check }); // an invalid check fails already here, not at the first part
  const temTerminal = agente.ferramentas.includes("terminal");
  const notice = buildClaudeNotice({ temTerminal, check });

  return async function runOnClaude(part, {
    pasta, registro, prazoEmMs, comando, sinal, executarProcesso, readStatus = readFolderStatus,
  }) {
    const modo = roleMode(part.papel);
    const deadline = prazoEmMs ?? (modo === "leitura" ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS);
    const statusBefore = modo === "leitura" ? await readStatus(pasta) : null;
    const changed = async () => (modo === "leitura" ? unrequestedFiles(statusBefore, await readStatus(pasta)) : []);

    let response;
    try {
      const { structuredOutput } = await runClaudeWithSchema(
        { agente, prompt: buildPrompt(part, modo, notice), esquema: RESPONSE_SCHEMA, check, caminhoDoPadrao },
        { pasta, registro, prazoEmMs: deadline, comando, sinal, executarProcesso },
      );
      const reason = invalidResponseReason(structuredOutput);
      if (reason) throw new AdapterResponseError("claude", reason, registro);
      response = { status: structuredOutput.status, resumo: structuredOutput.resumo, pendente: structuredOutput.pendente };
    } catch (error) {
      await attachUnrequestedFiles(error, changed);
      throw error;
    }
    return { modo, ...response, registro, unrequestedFiles: await changed() };
  };
}
