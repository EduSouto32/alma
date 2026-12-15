/**
 * Funções puras de formatação e cálculo para a árvore de agentes.
 * Sem acesso a DOM nem relógio interno.
 */

const ROTULOS_DE_ESTADO = Object.freeze({
  rodando: "Rodando",
  pronto: "Pronto",
  bloqueado: "Bloqueado",
  "falta-contexto": "Falta contexto",
  interrompido: "Interrompido",
  trabalhando: "Trabalhando",
  parada: "Parada",
});

/**
 * Formata uma duração em milissegundos de forma compacta.
 * Exemplos: 0 → "0s", 4000 → "4s", 192000 → "3m 12s", 3900000 → "1h 05m".
 *
 * @param {number} ms
 * @returns {string}
 */
export function duracao(ms) {
  if (typeof ms !== "number" || !Number.isFinite(ms) || ms <= 0) {
    return "0s";
  }

  const totalSegundos = Math.floor(ms / 1000);

  if (totalSegundos < 60) {
    return `${totalSegundos}s`;
  }

  if (totalSegundos < 3600) {
    const minutos = Math.floor(totalSegundos / 60);
    const segundos = totalSegundos % 60;
    return `${minutos}m ${String(segundos).padStart(2, "0")}s`;
  }

  const horas = Math.floor(totalSegundos / 3600);
  const minutos = Math.floor((totalSegundos % 3600) / 60);
  return `${horas}h ${String(minutos).padStart(2, "0")}m`;
}

/**
 * Devolve o rótulo legível em português para o estado de um agente ou sessão.
 *
 * @param {string} estado
 * @returns {string}
 */
export function rotuloDoEstado(estado) {
  if (typeof estado !== "string") {
    return "Desconhecido";
  }

  return Object.hasOwn(ROTULOS_DE_ESTADO, estado)
    ? ROTULOS_DE_ESTADO[estado]
    : "Desconhecido";
}

/**
 * Calcula a fração de agentes executados em Gemini e em Claude.
 * Nunca divide por zero quando a lista está vazia ou sem IAs reconhecidas.
 *
 * @param {Array<{ ia?: string }>} agentes
 * @returns {{ gemini: number, claude: number }}
 */
export function proporcaoDasIas(agentes) {
  if (!Array.isArray(agentes) || agentes.length === 0) {
    return { gemini: 0, claude: 0 };
  }

  let totalGemini = 0;
  let totalClaude = 0;

  for (const agente of agentes) {
    if (agente?.ia === "gemini") {
      totalGemini += 1;
    } else if (agente?.ia === "claude") {
      totalClaude += 1;
    }
  }

  const totalReconhecido = totalGemini + totalClaude;

  if (totalReconhecido === 0) {
    return { gemini: 0, claude: 0 };
  }

  return {
    gemini: totalGemini / totalReconhecido,
    claude: totalClaude / totalReconhecido,
  };
}
