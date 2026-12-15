// Does the reviewer's response follow the contract? Pure function. `notChecked` is only recorded: it does not prevent PASSED.

const VERDICTS = ["PASSED", "FAILED", "NOT_PROVEN"];

/**
 * PASSED with a blocking finding, or FAILED with none, is inconsistent.
 * @param {unknown} response
 * @returns {string | null} the problem, or null if the response is valid
 */
export function validateReviewerResponse(response) {
  if (typeof response !== "object" || response === null) return "the response is not an object";
  if (!VERDICTS.includes(response.verdict)) return `unknown verdict: ${JSON.stringify(response.verdict)}`;
  if (!Array.isArray(response.findings)) return "findings is not a list";
  for (const [index, finding] of response.findings.entries()) {
    if (typeof finding !== "object" || finding === null || typeof finding.file !== "string" || typeof finding.defect !== "string") {
      return `finding ${index + 1} has no file and defect as text`;
    }
    if (typeof finding.blocks !== "boolean") return `finding ${index + 1} does not say whether it blocks (true or false)`;
  }
  const blocking = response.findings.some((finding) => finding.blocks);
  if (response.verdict === "PASSED" && blocking) return "PASSED with a blocking finding";
  if (response.verdict === "FAILED" && !blocking) return "FAILED without any blocking finding";
  return null;
}
