// Decides whether the work continues normally or switches AI, according to the worst window of each one. Pure function.

/** Highest usage among the known windows, or null. @returns {number | null} */
export function worstWindow(quota) {
  if (!quota || typeof quota !== "object") return null;
  const values = [quota.session, quota.week].filter((v) => typeof v === "number" && Number.isFinite(v));
  return values.length > 0 ? Math.max(...values) : null;
}

/**
 * Evaluates Claude and Gemini against the percentage limit (default: 80%).
 * Unknown quota (null) does not count as at the limit.
 *
 * @param {{
 *   claude: { session: number | null, week: number | null } | null | undefined,
 *   gemini: { session: number | null, week: number | null } | null | undefined,
 *   limit?: number
 * }} input
 * @returns {"normal" | "gemini-at-limit" | "claude-at-limit" | "both-at-limit"}
 */
export function decideByQuota({ claude, gemini, limit = 80 }) {
  const worstClaude = worstWindow(claude);
  const worstGemini = worstWindow(gemini);

  const claudeAtLimit = worstClaude !== null && worstClaude >= limit;
  const geminiAtLimit = worstGemini !== null && worstGemini >= limit;

  if (claudeAtLimit && geminiAtLimit) return "both-at-limit";
  if (claudeAtLimit) return "claude-at-limit";
  if (geminiAtLimit) return "gemini-at-limit";
  return "normal";
}
