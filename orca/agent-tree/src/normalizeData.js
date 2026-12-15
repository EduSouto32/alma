/**
 * Pure functions that validate and normalize the data received from the worker.
 * No access to the DOM or to an internal clock.
 */

const VALID_AGENT_STATES = new Set([
  "rodando",
  "pronto",
  "bloqueado",
  "falta-contexto",
  "interrompido",
]);

const VALID_AIS = new Set(["gemini", "claude"]);

/**
 * Converts an ISO date or a numeric timestamp to milliseconds.
 *
 * @param {number|string|null|undefined} value
 * @returns {number|null}
 */
export function toMilliseconds(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim().length > 0) {
    const converted = Date.parse(value);
    return Number.isFinite(converted) ? converted : null;
  }

  return null;
}

/**
 * Normalizes arbitrary text coming from the data for exclusive use in textContent.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function safeText(value) {
  if (typeof value === "string") {
    return value;
  }

  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "object") {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return "";
    }
  }

  return String(value);
}

/**
 * Builds the unique key of an agent within its session.
 *
 * @param {string} sessionId
 * @param {string} agentId
 * @returns {string}
 */
export function agentKey(sessionId, agentId) {
  return `${sessionId}::${agentId}`;
}

/**
 * Normalizes the AI identifier of an agent to a known value.
 *
 * @param {unknown} ai
 * @returns {string}
 */
export function normalizeAi(ai) {
  return VALID_AIS.has(ai) ? ai : "desconhecida";
}

/**
 * Normalizes the state of an agent to a known value.
 *
 * @param {unknown} state
 * @returns {string}
 */
export function normalizeAgentState(state) {
  return VALID_AGENT_STATES.has(state) ? state : "desconhecido";
}

/**
 * Returns the agent list of a session safely.
 *
 * @param {object} session
 * @returns {Array<object>}
 */
export function getSessionAgents(session) {
  return Array.isArray(session?.agentes) ? session.agentes : [];
}

/**
 * Normalizes the `{ sessoes, geradoEm }` package coming from the plugin.
 *
 * @param {unknown} data
 * @returns {{ sessoes: Array<object>, geradoEm: number|string|null }}
 */
export function normalizeDataPackage(data) {
  return {
    sessoes: Array.isArray(data?.sessoes) ? data.sessoes : [],
    geradoEm: data?.geradoEm ?? null,
  };
}

/**
 * Calculates the elapsed time in milliseconds of an agent.
 *
 * @param {object} agent
 * @param {number} nowMs
 * @param {number|string|null|undefined} generatedAt
 * @returns {number}
 */
export function agentTimeMs(agent, nowMs, generatedAt) {
  const startMs = toMilliseconds(agent?.inicio);
  if (startMs === null) {
    return 0;
  }

  const endMs = toMilliseconds(agent?.fim);
  if (endMs !== null) {
    return Math.max(0, endMs - startMs);
  }

  if (agent?.estado === "rodando") {
    return Math.max(0, nowMs - startMs);
  }

  const referenceMs = toMilliseconds(generatedAt);
  if (referenceMs !== null) {
    return Math.max(0, referenceMs - startMs);
  }

  return 0;
}
