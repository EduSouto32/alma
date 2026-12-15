/**
 * Pure formatting and calculation functions for the agent tree.
 * No access to the DOM or to an internal clock.
 */

const STATE_LABELS = Object.freeze({
  rodando: "Running",
  pronto: "Ready",
  bloqueado: "Blocked",
  "falta-contexto": "Missing context",
  interrompido: "Interrupted",
  trabalhando: "Working",
  parada: "Idle",
});

/**
 * Formats a duration in milliseconds compactly.
 * Examples: 0 → "0s", 4000 → "4s", 192000 → "3m 12s", 3900000 → "1h 05m".
 *
 * @param {number} ms
 * @returns {string}
 */
export function duracao(ms) {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms <= 0) {
    return "0s";
  }

  const totalSeconds = Math.floor(ms / 1000);

  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }

  if (totalSeconds < 3600) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}m ${String(seconds).padStart(2, "0")}s`;
  }

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}

/**
 * Returns the readable label for the state of an agent or session.
 *
 * @param {string} estado
 * @returns {string}
 */
export function stateLabel(estado) {
  if (typeof estado !== "string") {
    return "Unknown";
  }

  return Object.hasOwn(STATE_LABELS, estado)
    ? STATE_LABELS[estado]
    : "Unknown";
}

/**
 * Calculates the share of agents run on Gemini and on Claude.
 * Never divides by zero when the list is empty or has no recognized AIs.
 *
 * @param {Array<{ ia?: string }>} agentes
 * @returns {{ gemini: number, claude: number }}
 */
export function aiProportion(agentes) {
  if (!Array.isArray(agentes) || agentes.length === 0) {
    return { gemini: 0, claude: 0 };
  }

  let totalGemini = 0;
  let totalClaude = 0;

  for (const agent of agentes) {
    if (agent?.ia === "gemini") {
      totalGemini += 1;
    } else if (agent?.ia === "claude") {
      totalClaude += 1;
    }
  }

  const totalRecognized = totalGemini + totalClaude;

  if (totalRecognized === 0) {
    return { gemini: 0, claude: 0 };
  }

  return {
    gemini: totalGemini / totalRecognized,
    claude: totalClaude / totalRecognized,
  };
}
