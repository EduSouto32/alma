/**
 * Local panel state: sessions, selected agent and session expansion.
 * No access to the DOM or to an internal clock.
 */

import {
  agentKey,
  normalizeDataPackage,
  getSessionAgents,
  safeText,
} from "./normalizeData.js";

/**
 * Creates an isolated instance of the panel state.
 */
export function createPanelState() {
  let sessions = [];
  let generatedAt = null;
  let selectedAgentKey = null;
  let firstLoadDone = false;
  let knownAgents = new Set();
  const manuallyExpanded = new Map();
  const lastStateOfSessions = new Map();

  /**
   * Processes a bundle received from the plugin and returns the keys of the new agents.
   *
   * @param {unknown} data
   * @returns {Set<string>}
   */
  function aplicarDados(data) {
    const bundle = normalizeDataPackage(data);
    const newAgents = new Set();
    const currentKeys = new Set();

    for (const session of bundle.sessoes) {
      const sessionId = safeText(session?.id);

      for (const agent of getSessionAgents(session)) {
        const key = agentKey(sessionId, safeText(agent?.id));
        currentKeys.add(key);

        if (firstLoadDone && !knownAgents.has(key)) {
          newAgents.add(key);
        }
      }
    }

    knownAgents = currentKeys;

    if (
      selectedAgentKey !== null &&
      !currentKeys.has(selectedAgentKey)
    ) {
      selectedAgentKey = null;
    }

    sessions = bundle.sessoes;
    generatedAt = bundle.geradoEm;
    firstLoadDone = true;

    return newAgents;
  }

  /**
   * Determines whether a session should be collapsed.
   * "parada" (idle) sessions start collapsed; "trabalhando" (working) sessions start open.
   *
   * @param {object} session
   * @returns {boolean}
   */
  function sessaoEstaRecolhida(session) {
    const id = safeText(session?.id);
    const currentState =
      session?.estado === "trabalhando" ? "trabalhando" : "parada";
    const previousState = lastStateOfSessions.get(id);

    if (previousState !== undefined && previousState !== currentState) {
      manuallyExpanded.delete(id);
    }

    lastStateOfSessions.set(id, currentState);

    if (manuallyExpanded.has(id)) {
      return !manuallyExpanded.get(id);
    }

    return currentState === "parada";
  }

  /**
   * Records the manual expand/collapse toggle of a session.
   *
   * @param {string} sessionId
   * @param {boolean} wasCollapsed
   */
  function alternarExpansaoDaSessao(sessionId, wasCollapsed) {
    manuallyExpanded.set(sessionId, wasCollapsed);
  }

  /**
   * Toggles the selection of an agent in the tree.
   *
   * @param {string} key
   */
  function alternarSelecaoDoAgente(key) {
    selectedAgentKey = selectedAgentKey === key ? null : key;
  }

  return {
    obterSessoes: () => sessions,
    obterGeradoEm: () => generatedAt,
    agenteEstaSelecionado: (key) => selectedAgentKey === key,
    aplicarDados,
    sessaoEstaRecolhida,
    alternarExpansaoDaSessao,
    alternarSelecaoDoAgente,
  };
}
