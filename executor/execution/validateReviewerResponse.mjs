// Does the reviewer's response follow the contract? Pure function. `naoConferido` is only recorded: it does not prevent PASSOU.

const VERDICTS = ["PASSOU", "FALHOU", "NAO_PROVADO"];

/**
 * PASSOU with a blocking finding, or FALHOU with none, is inconsistent.
 * @param {unknown} response
 * @returns {string | null} the problem, or null if the response is valid
 */
export function validateReviewerResponse(response) {
  if (typeof response !== "object" || response === null) return "the response is not an object";
  if (!VERDICTS.includes(response.veredito)) return `unknown verdict: ${JSON.stringify(response.veredito)}`;
  if (!Array.isArray(response.achados)) return "findings is not a list";
  for (const [index, finding] of response.achados.entries()) {
    if (typeof finding !== "object" || finding === null || typeof finding.arquivo !== "string" || typeof finding.defeito !== "string") {
      return `finding ${index + 1} has no file and defect as text`;
    }
    if (typeof finding.bloqueia !== "boolean") return `finding ${index + 1} does not say whether it blocks (true or false)`;
  }
  const blocking = response.achados.some((finding) => finding.bloqueia);
  if (response.veredito === "PASSOU" && blocking) return "PASSOU with a blocking finding";
  if (response.veredito === "FALHOU" && !blocking) return "FALHOU without any blocking finding";
  return null;
}
