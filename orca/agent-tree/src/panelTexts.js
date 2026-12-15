/**
 * Pure formatting functions for the texts shown in the panel.
 * No access to the DOM or to an internal clock.
 */

import { duracao } from "./treeDrawing.js";
import { getSessionAgents, safeText } from "./normalizeData.js";

/**
 * Resolves the main (title) and secondary (project) texts of the session header.
 * Without a title, returns only the project name as the main text.
 *
 * @param {object} sessao
 * @returns {{ principal: string, secundario: string, dica: string }}
 */
export function sessionLabels(sessao) {
  const title = safeText(sessao?.titulo).trim();
  const name = safeText(sessao?.nome).trim();

  if (title.length > 0) {
    const dica = name.length > 0 ? `${title} — ${name}` : title;
    return { principal: title, secundario: name, dica };
  }

  const principal = name || "Unnamed session";
  return { principal, secundario: "", dica: principal };
}

/**
 * Formats the agent count in the session header.
 *
 * @param {object} sessao
 * @param {Array<object>} agentes
 * @param {boolean} recolhida
 * @param {number} agoraMs
 * @returns {string}
 */
export function sessionCountText(sessao, agentes, recolhida, agoraMs) {
  const total = agentes.length;
  const running = agentes.filter(
    (agente) => agente?.estado === "rodando"
  ).length;

  if (!recolhida && sessao?.estado === "trabalhando" && running > 0) {
    return `${running} running · ${total}`;
  }

  const count = total === 1 ? "1 agent" : `${total} agents`;
  if (
    sessao?.estado !== "parada" ||
    typeof sessao?.ultimaAtividade !== "number"
  ) {
    return count;
  }

  return `${count} · ${duracao(Math.max(0, agoraMs - sessao.ultimaAtividade))} ago`;
}

/**
 * Formats the summary text in the panel's overall header.
 *
 * @param {Array<object>} sessoes
 * @returns {string}
 */
export function overallSummaryText(sessoes) {
  if (!Array.isArray(sessoes) || sessoes.length === 0) {
    return "";
  }

  let running = 0;
  let active = 0;

  for (const sessao of sessoes) {
    if (sessao?.estado === "trabalhando") {
      active += 1;
    }

    for (const agente of getSessionAgents(sessao)) {
      if (agente?.estado === "rodando") {
        running += 1;
      }
    }
  }

  if (running > 0) {
    return `${running} running`;
  }

  if (active > 0) {
    return active === 1 ? "1 active" : `${active} active`;
  }

  return sessoes.length === 1 ? "1 session" : `${sessoes.length} sessions`;
}

/**
 * Formats the technical metadata line (model and tools) of the detail.
 *
 * @param {object} agente
 * @returns {string}
 */
export function agentMetadataText(agente) {
  const parts = [];
  const model = safeText(agente?.modelo).trim();

  if (model.length > 0) {
    parts.push(model);
  }

  if (Array.isArray(agente?.ferramentas) && agente.ferramentas.length > 0) {
    const amount = agente.ferramentas.length;
    parts.push(
      amount === 1 ? "1 tool" : `${amount} tools`
    );
  } else if (
    typeof agente?.ferramentas === "number" &&
    Number.isFinite(agente.ferramentas) &&
    agente.ferramentas > 0
  ) {
    parts.push(
      agente.ferramentas === 1
        ? "1 tool"
        : `${agente.ferramentas} tools`
    );
  }

  return parts.join(" · ");
}

/**
 * Builds the accessible label of an agent's row.
 *
 * @param {{ tipoTexto: string, iaNormalizada: string, descricaoTexto: string, stateLabelText: string, tempoFormatado: string }} campos
 * @returns {string}
 */
export function agentAccessibleLabel({
  tipoTexto,
  iaNormalizada,
  descricaoTexto,
  stateLabelText,
  tempoFormatado,
}) {
  return [
    tipoTexto,
    iaNormalizada !== "desconhecida" ? iaNormalizada : "",
    descricaoTexto,
    stateLabelText,
    tempoFormatado,
  ]
    .filter(Boolean)
    .join(", ");
}

/**
 * Extracts a safe message to show on the error screen.
 *
 * @param {unknown} error
 * @returns {string}
 */
export function errorMessage(error) {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim();
  }

  if (typeof error === "string" && error.trim().length > 0) {
    return error.trim();
  }

  return "The plugin service did not respond.";
}
