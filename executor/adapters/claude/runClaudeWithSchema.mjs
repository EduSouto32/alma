// O baixo nível do adaptador do Claude: roda um agente com um prompt e um esquema JSON e devolve o structured_output.
// O prompt vai pelo stdin (não tem teto de linha). Quem chama valida o structured_output contra o esquema dele:
// a revisão e o adaptador de partes usam esta função. O registro fica FORA da pasta, onde o agente lê, escreve e o diff enxerga.
import { READ_TIMEOUT_MS } from "../shared/timeouts.mjs";
import { runProcess } from "../shared/runProcess.mjs";
import { validateRecordOutsideFolder } from "../shared/validateRecordOutsideFolder.mjs";
import { parseClaudeOutput } from "./parseClaudeOutput.mjs";
import { buildClaudeArguments } from "./buildClaudeArguments.mjs";

/**
 * @param {{ agente: import("../../agents/validateAgent.mjs").Agente, prompt: string, esquema: object, check?: string, caminhoDoPadrao: string }} pedido
 * @param {{ pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal, executarProcesso?: typeof runProcess }} opcoes
 * @returns {Promise<{ structuredOutput: object, permissionDenials: object[], custoEmUsd: number | null }>}
 * @throws {import("../shared/adapterErrors.mjs").AdapterError} prazo, saída, resposta, falha (is_error), prompt grande, registro dentro da pasta ou check inválido
 */
export async function runClaudeWithSchema(
  { agente, prompt, esquema, check, caminhoDoPadrao },
  { pasta, registro, prazoEmMs = READ_TIMEOUT_MS, comando = "claude", sinal, executarProcesso = runProcess },
) {
  validateRecordOutsideFolder(registro, pasta, "claude");
  const argumentos = buildClaudeArguments({ agente, esquema, caminhoDoPadrao, check });
  const saida = await executarProcesso({ comando, argumentos, cwd: pasta, prazoEmMs, registro, entrada: prompt, sinal });
  return parseClaudeOutput(saida, { registro, prazoEmMs });
}
