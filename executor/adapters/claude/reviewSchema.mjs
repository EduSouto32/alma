// The JSON schema the reviewer must follow in its response (--json-schema), and the verdicts and modes that exist.

export const VERDICTS = Object.freeze(["PASSED", "FAILED", "NOT_PROVEN"]);
export const REVIEW_MODES = Object.freeze(["normal", "adversarial", "re-review"]);

export const REVIEW_SCHEMA = Object.freeze({
  type: "object",
  properties: {
    verdict: { type: "string", enum: [...VERDICTS] },
    findings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          file: { type: "string" },
          line: { type: ["integer", "null"], minimum: 1, description: "the line (1 or more), or null if there is none" },
          defect: { type: "string", description: "the defect and the scenario that breaks it" },
          fix: { type: "string", description: "the suggested fix, in one line" },
          blocks: { type: "boolean", description: "true only if the defect prevents the part from being accepted (see the criterion in the prompt)" },
        },
        required: ["file", "line", "defect", "fix", "blocks"],
        additionalProperties: false,
      },
    },
    notChecked: { type: "string", description: "what could not be checked, or empty" },
  },
  required: ["verdict", "findings", "notChecked"],
  additionalProperties: false,
});

/** The caps on the response texts: past them, the text is cut (see normalizeReview). */
export const TEXT_LIMITS = Object.freeze({ file: 300, defect: 1_000, fix: 1_000, notChecked: 2_000 });
