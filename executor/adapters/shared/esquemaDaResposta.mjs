// O esquema JSON que o agy é obrigado a seguir na resposta (--json-schema), e os status que ele aceita.

export const STATUS_DA_RESPOSTA = Object.freeze(["PRONTO", "BLOQUEADO", "FALTA_CONTEXTO"]);

export const ESQUEMA_DA_RESPOSTA = Object.freeze({
  type: "object",
  properties: {
    status: { type: "string", enum: [...STATUS_DA_RESPOSTA] },
    resumo: { type: "string", description: "o que foi feito ou descoberto" },
    pendente: { type: "string", description: "o que não foi feito, ou vazio" },
  },
  required: ["status", "resumo", "pendente"],
  additionalProperties: false,
});

/** @returns {string | null} o motivo de a resposta não seguir o esquema, ou null se segue */
export function motivoDaRespostaInvalida(resposta) {
  if (resposta === null || typeof resposta !== "object" || Array.isArray(resposta)) return "falta o structured_output";
  if (!STATUS_DA_RESPOSTA.includes(resposta.status)) return `status inválido: ${JSON.stringify(resposta.status)}`;
  if (typeof resposta.resumo !== "string" || typeof resposta.pendente !== "string") return "resumo e pendente precisam ser texto";
  return null;
}
