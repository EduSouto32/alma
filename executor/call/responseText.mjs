// What the orchestrator reads: the AI response and the four lines that the delegating skill asks of every agent. Pure function.

/**
 * @param {{ ia: string, mode: string, status: string, summary: string, pending: string, logFile: string, files: string }} response
 * @returns {string}
 */
export function responseText({ ia, mode, status, summary, pending, logFile, files }) {
  return [
    ...(summary ? [summary, ""] : []),
    `STATUS: ${status}`,
    `FILES: ${files || "none"}`,
    `VERIFICATION: ${ia} (${mode}) | ${logFile}`,
    `PENDING: ${pending || "none"}`,
  ].join("\n");
}
