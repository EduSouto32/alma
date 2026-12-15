// O reviewer do Claude: roda o agente reviewer sobre o diff de uma parte e devolve o veredito no formato do esquema.
// Sem terminal: o reviewer só lê, e o check já passou antes dele.
import { AdapterResponseError } from "../shared/adapterErrors.mjs";
import { REVIEW_SCHEMA } from "./reviewSchema.mjs";
import { invalidReviewReason } from "./invalidReviewReason.mjs";
import { normalizeReview } from "./normalizeReview.mjs";
import { buildReviewPrompt } from "./buildReviewPrompt.mjs";
import { runClaudeWithSchema } from "./runClaudeWithSchema.mjs";

/**
 * @typedef {{ arquivo: string, linha: number | null, defeito: string, correcao: string, bloqueia: boolean }} Achado
 * @param {{ agente: import("../../agents/validateAgent.mjs").Agente, caminhoDoPadrao: string }} configuracao
 * @returns {(
 *   pedido: { parte: { tarefa: string, pronto: string, arquivos?: string[] }, diff: string, modo: "normal" | "adversarial" | "re-revisao", achadosAnteriores?: Achado[] },
 *   opcoes: { pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal, executarProcesso?: Function },
 * ) => Promise<{ veredito: "PASSOU" | "FALHOU" | "NAO_PROVADO", achados: Achado[], naoConferido: string }>}
 */
export function createClaudeReviewer({ agente, caminhoDoPadrao }) {
  return async function revisarNoClaude(pedido, { pasta, registro, prazoEmMs, comando, sinal, executarProcesso }) {
    const { structuredOutput } = await runClaudeWithSchema(
      { agente, prompt: buildReviewPrompt(pedido), esquema: REVIEW_SCHEMA, caminhoDoPadrao },
      { pasta, registro, prazoEmMs, comando, sinal, executarProcesso },
    );
    const motivo = invalidReviewReason(structuredOutput);
    if (motivo) throw new AdapterResponseError("claude", motivo, registro);
    return normalizeReview(structuredOutput);
  };
}
