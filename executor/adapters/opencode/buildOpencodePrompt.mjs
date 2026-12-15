// Monta o prompt de uma parte de leitura no OpenCode: o prompt comum com o aviso fixo
// mais o pedido de resposta somente no JSON de RESPONSE_SCHEMA (o OpenCode não tem --json-schema). Função pura.
import { RESPONSE_SCHEMA } from "../shared/responseSchema.mjs";
import { buildPrompt } from "../shared/buildPrompt.mjs";
import { PRIVATE_PROFILE } from "./opencodeProfiles.mjs";

const INSTRUCAO_DE_FORMATO =
  `Responda SOMENTE com um objeto JSON válido (sem texto antes ou depois) que siga exatamente este esquema:\n${JSON.stringify(RESPONSE_SCHEMA)}`;

/**
 * @param {{ tarefa: string, pronto: string, partida?: string[], arquivos?: string[], correcao?: { arquivo: string, linha: number | null, defeito: string, correcao: string }[] }} parte
 * @param {import("./opencodeProfiles.mjs").PerfilDoOpencode} [perfil]
 * @returns {string}
 */
export function buildOpencodePrompt(parte, perfil = PRIVATE_PROFILE) {
  return `${buildPrompt(parte, "leitura", perfil.aviso)}\n\n${INSTRUCAO_DE_FORMATO}`;
}
