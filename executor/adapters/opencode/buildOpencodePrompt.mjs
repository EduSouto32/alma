// Builds the prompt for a read-mode part in OpenCode: the common prompt with the fixed notice
// plus the request to answer only in the JSON of RESPONSE_SCHEMA (OpenCode has no --json-schema). Pure function.
import { RESPONSE_SCHEMA } from "../shared/responseSchema.mjs";
import { buildPrompt } from "../shared/buildPrompt.mjs";
import { PRIVATE_PROFILE } from "./opencodeProfiles.mjs";

const FORMAT_INSTRUCTION =
  `Respond ONLY with a valid JSON object (no text before or after) that follows this schema exactly:\n${JSON.stringify(RESPONSE_SCHEMA)}`;

/**
 * @param {{ tarefa: string, pronto: string, partida?: string[], arquivos?: string[], correcao?: { arquivo: string, linha: number | null, defeito: string, correcao: string }[] }} part
 * @param {import("./opencodeProfiles.mjs").PerfilDoOpencode} [perfil]
 * @returns {string}
 */
export function buildOpencodePrompt(part, perfil = PRIVATE_PROFILE) {
  return `${buildPrompt(part, "leitura", perfil.aviso)}\n\n${FORMAT_INSTRUCTION}`;
}
