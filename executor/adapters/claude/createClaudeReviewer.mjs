// The Claude reviewer: runs the reviewer agent over a part's diff and returns the verdict in the schema format.
// No terminal: the reviewer only reads, and the check already passed before it.
import { AdapterResponseError } from "../shared/adapterErrors.mjs";
import { REVIEW_SCHEMA } from "./reviewSchema.mjs";
import { invalidReviewReason } from "./invalidReviewReason.mjs";
import { normalizeReview } from "./normalizeReview.mjs";
import { buildReviewPrompt } from "./buildReviewPrompt.mjs";
import { runClaudeWithSchema } from "./runClaudeWithSchema.mjs";

/**
 * @typedef {{ file: string, line: number | null, defect: string, fix: string, blocks: boolean }} Finding
 * @param {{ agent: import("../../agents/validateAgent.mjs").Agent, standardPath: string }} config
 * @returns {(
 *   request: { part: { task: string, done: string, files?: string[] }, diff: string, mode: "normal" | "adversarial" | "re-review", previousFindings?: Finding[] },
 *   options: { folder: string, logFile: string, timeoutMs?: number, command?: string, signal?: AbortSignal, processRunner?: Function },
 * ) => Promise<{ verdict: "PASSED" | "FAILED" | "NOT_PROVEN", findings: Finding[], notChecked: string }>}
 */
export function createClaudeReviewer({ agent, standardPath }) {
  return async function reviewOnClaude(request, { folder, logFile, timeoutMs, command, signal, processRunner }) {
    const { structuredOutput } = await runClaudeWithSchema(
      { agent, prompt: buildReviewPrompt(request), schema: REVIEW_SCHEMA, standardPath },
      { folder, logFile, timeoutMs, command, signal, processRunner },
    );
    const reason = invalidReviewReason(structuredOutput);
    if (reason) throw new AdapterResponseError("claude", reason, logFile);
    return normalizeReview(structuredOutput);
  };
}
