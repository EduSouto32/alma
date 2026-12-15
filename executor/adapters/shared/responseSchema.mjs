// The JSON schema the agy must follow in its response (--json-schema), and the statuses it accepts.

export const RESPONSE_STATUS = Object.freeze(["PRONTO", "BLOQUEADO", "FALTA_CONTEXTO"]);

export const RESPONSE_SCHEMA = Object.freeze({
  type: "object",
  properties: {
    status: { type: "string", enum: [...RESPONSE_STATUS] },
    resumo: { type: "string", description: "what was done or found" },
    pendente: { type: "string", description: "what was not done, or empty" },
  },
  required: ["status", "resumo", "pendente"],
  additionalProperties: false,
});

/** @returns {string | null} the reason the response does not follow the schema, or null if it does */
export function invalidResponseReason(response) {
  if (response === null || typeof response !== "object" || Array.isArray(response)) return "structured_output is missing";
  if (!RESPONSE_STATUS.includes(response.status)) return `invalid status: ${JSON.stringify(response.status)}`;
  if (typeof response.resumo !== "string" || typeof response.pendente !== "string") return "resumo and pendente must be text";
  return null;
}
