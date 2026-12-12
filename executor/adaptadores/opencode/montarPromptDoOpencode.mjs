// Monta o prompt de uma parte de leitura no OpenCode: o prompt comum com o aviso fixo de agentes/opencode.md
// mais o pedido de resposta somente no JSON de ESQUEMA_DA_RESPOSTA (o OpenCode não tem --json-schema). Função pura.
import { ESQUEMA_DA_RESPOSTA } from "../comum/esquemaDaResposta.mjs";
import { montarPrompt } from "../comum/montarPrompt.mjs";
import { AVISO_FIXO } from "./avisoFixo.mjs";

const INSTRUCAO_DE_FORMATO =
  `Responda SOMENTE com um objeto JSON válido (sem texto antes ou depois) que siga exatamente este esquema:\n${JSON.stringify(ESQUEMA_DA_RESPOSTA)}`;

/**
 * @param {{ tarefa: string, pronto: string, partida?: string[], arquivos?: string[], correcao?: { arquivo: string, linha: number | null, defeito: string, correcao: string }[] }} parte
 * @returns {string}
 */
export function montarPromptDoOpencode(parte) {
  return `${montarPrompt(parte, "leitura", AVISO_FIXO)}\n\n${INSTRUCAO_DE_FORMATO}`;
}
