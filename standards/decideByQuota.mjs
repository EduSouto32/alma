// Decide se o trabalho deve continuar normal ou trocar de IA conforme a pior janela de cada uma. Função pura.

/** Maior uso entre as janelas conhecidas, ou null. @returns {number | null} */
export function worstWindow(cota) {
  if (!cota || typeof cota !== "object") return null;
  const valores = [cota.sessao, cota.semana].filter((v) => typeof v === "number" && Number.isFinite(v));
  return valores.length > 0 ? Math.max(...valores) : null;
}

/**
 * Avalia Claude e Gemini contra o limite percentual (padrão: 80%).
 * Cota desconhecida (null) não conta como no limite.
 *
 * @param {{
 *   claude: { sessao: number | null, semana: number | null } | null | undefined,
 *   gemini: { sessao: number | null, semana: number | null } | null | undefined,
 *   limite?: number
 * }} entrada
 * @returns {"normal" | "gemini-no-limite" | "claude-no-limite" | "os-dois-no-limite"}
 */
export function decideByQuota({ claude, gemini, limite = 80 }) {
  const piorClaude = worstWindow(claude);
  const piorGemini = worstWindow(gemini);

  const claudeNoLimite = piorClaude !== null && piorClaude >= limite;
  const geminiNoLimite = piorGemini !== null && piorGemini >= limite;

  if (claudeNoLimite && geminiNoLimite) return "os-dois-no-limite";
  if (claudeNoLimite) return "claude-no-limite";
  if (geminiNoLimite) return "gemini-no-limite";
  return "normal";
}
