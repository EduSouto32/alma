// O adaptador do Claude para uma parte do plano: mesma assinatura e mesmo retorno de runOnAgy, para o executor
// trocar um pelo outro. Monta o prompt, roda o agente pelo claude, valida a resposta contra o esquema da parte e,
// em leitura, aponta o que mudou sem pedido (o modo "default" com Bash só do check já limita, mas a conferência fica).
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
 * @param {{ agente: import("../../agents/validateAgent.mjs").Agente, check?: string, caminhoDoPadrao: string }} configuracao
 * @throws {import("./claudeErrors.mjs").ClaudeInvalidCheckError} se o agente tem terminal e o check não serve como regra
 *   agente que roda as partes; check é o comando exato que ele pode rodar (se tem terminal); caminhoDoPadrao é o CLAUDE.md da soulAgents
 * @returns {(
 *   parte: { papel: string, tarefa: string, pronto: string, partida?: string[], arquivos?: string[] },
 *   opcoes: { pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal,
 *             executarProcesso?: Function, readStatus?: (pasta: string) => Promise<string> },
 * ) => Promise<{ modo: string, status: string, resumo: string, pendente: string, registro: string, unrequestedFiles: string[] }>}
 */
export function createClaudeAdapter({ agente, check, caminhoDoPadrao }) {
  buildPermissionRules({ ferramentas: claudeTools(agente), check }); // check inválido falha já aqui, não na primeira parte
  const temTerminal = agente.ferramentas.includes("terminal");
  const aviso = buildClaudeNotice({ temTerminal, check });

  return async function rodarNoClaude(parte, {
    pasta, registro, prazoEmMs, comando, sinal, executarProcesso, readStatus = readFolderStatus,
  }) {
    const modo = roleMode(parte.papel);
    const prazo = prazoEmMs ?? (modo === "leitura" ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS);
    const statusAntes = modo === "leitura" ? await readStatus(pasta) : null;
    const mudou = async () => (modo === "leitura" ? unrequestedFiles(statusAntes, await readStatus(pasta)) : []);

    let resposta;
    try {
      const { structuredOutput } = await runClaudeWithSchema(
        { agente, prompt: buildPrompt(parte, modo, aviso), esquema: RESPONSE_SCHEMA, check, caminhoDoPadrao },
        { pasta, registro, prazoEmMs: prazo, comando, sinal, executarProcesso },
      );
      const motivo = invalidResponseReason(structuredOutput);
      if (motivo) throw new AdapterResponseError("claude", motivo, registro);
      resposta = { status: structuredOutput.status, resumo: structuredOutput.resumo, pendente: structuredOutput.pendente };
    } catch (erro) {
      await attachUnrequestedFiles(erro, mudou);
      throw erro;
    }
    return { modo, ...resposta, registro, unrequestedFiles: await mudou() };
  };
}
