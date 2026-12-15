// Monta o prompt de uma parte de leitura no OpenCode: o prompt comum com o aviso fixo
// mais o pedido de resposta somente no JSON de ESQUEMA_DA_RESPOSTA (o OpenCode não tem --json-schema). Função pura.
import { ESQUEMA_DA_RESPOSTA } from "../shared/esquemaDaResposta.mjs";
import { montarPrompt } from "../shared/montarPrompt.mjs";
import { PERFIL_PRIVADO } from "./perfisDoOpencode.mjs";

const INSTRUCAO_DE_FORMATO =
  `Responda SOMENTE com um objeto JSON válido (sem texto antes ou depois) que siga exatamente este esquema:\n${JSON.stringify(ESQUEMA_DA_RESPOSTA)}`;

/**
 * @param {{ tarefa: string, pronto: string, partida?: string[], arquivos?: string[], correcao?: { arquivo: string, linha: number | null, defeito: string, correcao: string }[] }} parte
 * @param {import("./perfisDoOpencode.mjs").PerfilDoOpencode} [perfil]
 * @returns {string}
 */
export function montarPromptDoOpencode(parte, perfil = PERFIL_PRIVADO) {
  return `${montarPrompt(parte, "leitura", perfil.aviso)}\n\n${INSTRUCAO_DE_FORMATO}`;
}
