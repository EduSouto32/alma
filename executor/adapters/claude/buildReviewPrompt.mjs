// Builds the review prompt: mode, criterion for what blocks, part, earlier findings and the diff, both delimited and stated as data. Pure function.
import { findingsBlock, delimitAsData, list } from "../shared/promptBlocks.mjs";
import { REVIEW_MODES } from "./reviewSchema.mjs";

const WARNING =
  "Rules for this review: the project check has already passed; do not run it or ask anyone to run it. You only read and point out; do not edit anything, do not leave this folder, and do not read .env, keys or certificates. The response goes in the schema format, in place of the final lines your agent describes (STATUS, findings in text): fill in verdict (PASSED, FAILED or NOT_PROVEN), the findings with file, line (1 or more, or null), defect, fix and blocks, and what you could not check.";

const CRITERION =
  `Verdict criterion:
- blocks=true only for a defect that makes the part fail the task or the "done when", loses data, opens a security hole, or breaks a standard rule within the files the part may touch.
- An improvement, validation or requirement nobody asked for, and what would require changing files outside the part's files, go as a finding with blocks=false: they are observations and do not fail the review.
- FAILED requires at least one finding with blocks=true. Without any, the verdict is PASSED (the observations may go along).
- Not having run the code is not a caveat: the check has already passed. If there is missing evidence that could hide a blocking defect, the verdict is NOT_PROVEN, and notChecked says what was missing.`;

const RE_REVIEW_CRITERION =
  "In a re-review, judge only the earlier findings (RESOLVED or NOT RESOLVED, and what was not resolved and blocks becomes a finding with blocks=true) and what the fix brought new. Do not look for a new defect in what the fix did not touch.";

/**
 * @param {{ part: { task: string, done: string, files?: string[] }, diff: string, mode: string, previousFindings?: { file: string, line: number | null, defect: string, fix: string }[] }} request
 */
export function buildReviewPrompt({ part, diff, mode, previousFindings }) {
  if (!REVIEW_MODES.includes(mode)) throw new Error(`unknown review mode: ${mode}`);
  return [
    WARNING,
    `Mode: ${mode}`,
    CRITERION,
    mode === "re-review" ? RE_REVIEW_CRITERION : null,
    `Task of the part:\n${part.task}`,
    `Done when:\n${part.done}`,
    list("Files the part may touch:", part.files),
    findingsBlock("The earlier findings to check are", previousFindings),
    delimitAsData("The diff to review is", diff),
  ].filter(Boolean).join("\n\n");
}
