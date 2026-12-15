// Leaves the reviewer's already validated response ready to go into prompts and logs: line breaks become spaces
// and each text fits its limit (the excess is cut, with an ellipsis). Pure function.
import { TEXT_LIMITS } from "./reviewSchema.mjs";

function fitText(text, limit) {
  const inOneLine = text.replace(/\s*[\r\n]+\s*/g, " ").trim();
  return inOneLine.length <= limit ? inOneLine : `${inOneLine.slice(0, limit - 1)}…`;
}

/** @param {{ verdict: string, findings: object[], notChecked: string }} review */
export function normalizeReview({ verdict, findings, notChecked }) {
  return {
    verdict,
    findings: findings.map((a) => ({
      file: fitText(a.file, TEXT_LIMITS.file),
      line: a.line,
      defect: fitText(a.defect, TEXT_LIMITS.defect),
      fix: fitText(a.fix, TEXT_LIMITS.fix),
      blocks: a.blocks,
    })),
    notChecked: fitText(notChecked, TEXT_LIMITS.notChecked),
  };
}
