// Builds the read model of a session with its name, activity state and sorted agents. Pure function.
import { sessionName } from "./sessionName.mjs";

const WORKING_WINDOW_MS = 120_000;

function compareStart(a, b) {
  const startA = typeof a?.inicio === "number" ? a.inicio : Infinity;
  const startB = typeof b?.inicio === "number" ? b.inicio : Infinity;
  if (startA === startB) return 0;
  return startA - startB;
}

/**
 * Builds the summary of a Claude session with its subagents sorted by start time.
 *
 * @param {{
 *   id: string,
 *   cwd: string | null | undefined,
 *   ultimaAtividade: number,
 *   agentes?: Array<{ inicio: number | null }>,
 *   agora: number,
 * }} entrada
 */
export function buildSession({ id, cwd, titulo = "", ultimaAtividade, agentes = [], agora }) {
  const sortedAgents = Array.isArray(agentes) ? [...agentes].sort(compareStart) : [];
  const recentConversation =
    typeof ultimaAtividade === "number" &&
    typeof agora === "number" &&
    agora - ultimaAtividade < WORKING_WINDOW_MS;
  // A background agent keeps running while the main conversation is idle.
  const working = recentConversation || sortedAgents.some((agent) => agent?.estado === "rodando");

  return {
    id,
    nome: sessionName(cwd),
    titulo,
    cwd: cwd ?? null,
    estado: working ? "trabalhando" : "parada",
    ultimaAtividade,
    agentes: sortedAgents,
  };
}
