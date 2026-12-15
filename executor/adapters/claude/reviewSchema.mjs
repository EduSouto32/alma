// The JSON schema the reviewer must follow in its response (--json-schema), and the verdicts and modes that exist.

export const VERDICTS = Object.freeze(["PASSOU", "FALHOU", "NAO_PROVADO"]);
export const REVIEW_MODES = Object.freeze(["normal", "adversarial", "re-revisao"]);

export const REVIEW_SCHEMA = Object.freeze({
  type: "object",
  properties: {
    veredito: { type: "string", enum: [...VERDICTS] },
    achados: {
      type: "array",
      items: {
        type: "object",
        properties: {
          arquivo: { type: "string" },
          linha: { type: ["integer", "null"], minimum: 1, description: "the line (1 or more), or null if there is none" },
          defeito: { type: "string", description: "the defect and the scenario that breaks it" },
          correcao: { type: "string", description: "the suggested fix, in one line" },
          bloqueia: { type: "boolean", description: "true only if the defect prevents the part from being accepted (see the criterion in the prompt)" },
        },
        required: ["arquivo", "linha", "defeito", "correcao", "bloqueia"],
        additionalProperties: false,
      },
    },
    naoConferido: { type: "string", description: "what could not be checked, or empty" },
  },
  required: ["veredito", "achados", "naoConferido"],
  additionalProperties: false,
});

/** The caps on the response texts: past them, the text is cut (see normalizeReview). */
export const TEXT_LIMITS = Object.freeze({ arquivo: 300, defeito: 1_000, correcao: 1_000, naoConferido: 2_000 });
