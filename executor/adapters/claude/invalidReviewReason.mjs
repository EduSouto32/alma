// Checks the reviewer's response against the schema and the verdict rule. Pure function.
// FAILED requires at least one blocking finding; PASSED cannot have any. The rest (observations) does not block.
import { VERDICTS } from "./reviewSchema.mjs";

const isText = (value) => typeof value === "string";

function reasonForFinding(finding, i) {
  if (finding === null || typeof finding !== "object" || Array.isArray(finding)) return `finding ${i}: is not an object`;
  if (!isText(finding.file) || !isText(finding.defect) || !isText(finding.fix)) return `finding ${i}: file, defect and fix must be text`;
  if (finding.line !== null && !(Number.isInteger(finding.line) && finding.line >= 1)) return `finding ${i}: line must be an integer from 1 up, or null`;
  if (typeof finding.blocks !== "boolean") return `finding ${i}: blocks must be true or false`;
  return null;
}

/** @returns {string | null} the reason the response is invalid, or null */
export function invalidReviewReason(response) {
  if (response === null || typeof response !== "object" || Array.isArray(response)) return "the response is not an object";
  if (!VERDICTS.includes(response.verdict)) return `invalid verdict: ${JSON.stringify(response.verdict)}`;
  if (!Array.isArray(response.findings)) return "findings must be a list";
  if (!isText(response.notChecked)) return "notChecked must be text";
  for (const [i, finding] of response.findings.entries()) {
    const reason = reasonForFinding(finding, i);
    if (reason) return reason;
  }
  const blocking = response.findings.some((finding) => finding.blocks);
  if (response.verdict === "FAILED" && !blocking) return "the verdict is FAILED, but no finding blocks";
  if (response.verdict === "PASSED" && blocking) return "the verdict is PASSED, but a finding blocks";
  return null;
}
