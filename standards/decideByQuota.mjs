// Decides whether the work continues normally or switches AI, according to the worst window of each one. Pure function.

/** Highest usage among the known windows, or null. @returns {number | null} */
export function worstWindow(quota) {
  if (!quota || typeof quota !== "object") return null;
  const values = [quota.sessao, quota.semana].filter((v) => typeof v === "number" && Number.isFinite(v));
  return values.length > 0 ? Math.max(...values) : null;
}

/**
 * Evaluates Claude and Gemini against the percentage limit (default: 80%).
 * Unknown quota (null) does not count as at the limit.
 *
 * @param {{
 *   claude: { sessao: number | null, semana: number | null } | null | undefined,
 *   gemini: { sessao: number | null, semana: number | null } | null | undefined,
 *   limite?: number
 * }} input
 * @returns {"normal" | "gemini-no-limite" | "claude-no-limite" | "os-dois-no-limite"}
 */
export function decideByQuota({ claude, gemini, limite = 80 }) {
  const worstClaude = worstWindow(claude);
  const worstGemini = worstWindow(gemini);

  const claudeAtLimit = worstClaude !== null && worstClaude >= limite;
  const geminiAtLimit = worstGemini !== null && worstGemini >= limite;

  if (claudeAtLimit && geminiAtLimit) return "os-dois-no-limite";
  if (claudeAtLimit) return "claude-no-limite";
  if (geminiAtLimit) return "gemini-no-limite";
  return "normal";
}
