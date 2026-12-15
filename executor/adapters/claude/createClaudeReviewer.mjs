// The Claude reviewer: runs the reviewer agent over a part's diff and returns the verdict in the schema format.
// No terminal: the reviewer only reads, and the check already passed before it.
import { AdapterResponseError } from "../shared/adapterErrors.mjs";
import { REVIEW_SCHEMA } from "./reviewSchema.mjs";
import { invalidReviewReason } from "./invalidReviewReason.mjs";
import { normalizeReview } from "./normalizeReview.mjs";
import { buildReviewPrompt } from "./buildReviewPrompt.mjs";
import { runClaudeWithSchema } from "./runClaudeWithSchema.mjs";

/**
 * @typedef {{ arquivo: string, linha: number | null, defeito: string, correcao: string, bloqueia: boolean }} Achado
 * @param {{ agente: import("../../agents/validateAgent.mjs").Agente, caminhoDoPadrao: string }} config
 * @returns {(
 *   request: { parte: { tarefa: string, pronto: string, arquivos?: string[] }, diff: string, modo: "normal" | "adversarial" | "re-revisao", achadosAnteriores?: Achado[] },
 *   options: { pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal, executarProcesso?: Function },
 * ) => Promise<{ veredito: "PASSOU" | "FALHOU" | "NAO_PROVADO", achados: Achado[], naoConferido: string }>}
 */
export function createClaudeReviewer({ agente, caminhoDoPadrao }) {
  return async function reviewOnClaude(request, { pasta, registro, prazoEmMs, comando, sinal, executarProcesso }) {
    const { structuredOutput } = await runClaudeWithSchema(
      { agente, prompt: buildReviewPrompt(request), esquema: REVIEW_SCHEMA, caminhoDoPadrao },
      { pasta, registro, prazoEmMs, comando, sinal, executarProcesso },
    );
    const reason = invalidReviewReason(structuredOutput);
    if (reason) throw new AdapterResponseError("claude", reason, registro);
    return normalizeReview(structuredOutput);
  };
}
