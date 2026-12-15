// O revisor do Claude: roda o agente revisor sobre o diff de uma parte e devolve o veredito no formato do esquema.
// Sem terminal: o revisor só lê, e o check já passou antes dele.
import { ErroDeRespostaDoAdaptador } from "../shared/errosDoAdaptador.mjs";
import { ESQUEMA_DA_REVISAO } from "./esquemaDaRevisao.mjs";
import { motivoDaRevisaoInvalida } from "./motivoDaRevisaoInvalida.mjs";
import { normalizarRevisao } from "./normalizarRevisao.mjs";
import { montarPromptDaRevisao } from "./montarPromptDaRevisao.mjs";
import { rodarClaudeComEsquema } from "./rodarClaudeComEsquema.mjs";

/**
 * @typedef {{ arquivo: string, linha: number | null, defeito: string, correcao: string, bloqueia: boolean }} Achado
 * @param {{ agente: import("../../agents/validarAgente.mjs").Agente, caminhoDoPadrao: string }} configuracao
 * @returns {(
 *   pedido: { parte: { tarefa: string, pronto: string, arquivos?: string[] }, diff: string, modo: "normal" | "adversarial" | "re-revisao", achadosAnteriores?: Achado[] },
 *   opcoes: { pasta: string, registro: string, prazoEmMs?: number, comando?: string, sinal?: AbortSignal, executarProcesso?: Function },
 * ) => Promise<{ veredito: "PASSOU" | "FALHOU" | "NAO_PROVADO", achados: Achado[], naoConferido: string }>}
 */
export function criarRevisorDoClaude({ agente, caminhoDoPadrao }) {
  return async function revisarNoClaude(pedido, { pasta, registro, prazoEmMs, comando, sinal, executarProcesso }) {
    const { structuredOutput } = await rodarClaudeComEsquema(
      { agente, prompt: montarPromptDaRevisao(pedido), esquema: ESQUEMA_DA_REVISAO, caminhoDoPadrao },
      { pasta, registro, prazoEmMs, comando, sinal, executarProcesso },
    );
    const motivo = motivoDaRevisaoInvalida(structuredOutput);
    if (motivo) throw new ErroDeRespostaDoAdaptador("claude", motivo, registro);
    return normalizarRevisao(structuredOutput);
  };
}
