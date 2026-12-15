/**
 * Draws a session block (header, ratio bar and agent list).
 */

import { aiProportion, stateLabel } from "./treeDrawing.js";
import {
  agentKey,
  getSessionAgents,
  safeText,
} from "./normalizeData.js";
import { sessionLabels, sessionCountText } from "./panelTexts.js";
import { createAgentNode } from "./drawAgent.js";

/**
 * Creates the 2 px bar with a session's Gemini/Claude ratio.
 *
 * @param {Array<object>} agents
 * @returns {HTMLElement}
 */
function createShareBar(agents) {
  const { gemini, claude } = aiProportion(agents);
  const geminiPercent = Math.max(0, Math.min(100, gemini * 100));
  const claudePercent = Math.max(0, Math.min(100, claude * 100));

  const bar = document.createElement("div");
  bar.className = "sessao-proporcao";
  bar.setAttribute("role", "img");
  bar.setAttribute(
    "aria-label",
    `AI share: ${Math.round(geminiPercent)}% Gemini, ${Math.round(claudePercent)}% Claude`
  );

  if (geminiPercent > 0) {
    const geminiSegment = document.createElement("span");
    geminiSegment.className = "sessao-proporcao-gemini";
    geminiSegment.style.width = `${geminiPercent.toFixed(2)}%`;
    bar.append(geminiSegment);
  }

  if (claudePercent > 0) {
    const claudeSegment = document.createElement("span");
    claudeSegment.className = "sessao-proporcao-claude";
    claudeSegment.style.width = `${claudePercent.toFixed(2)}%`;
    bar.append(claudeSegment);
  }

  return bar;
}

/**
 * Creates the full block of a session in the tree.
 *
 * @param {{
 *   sessao: object,
 *   agoraMs: number,
 *   geradoEm: number|string|null,
 *   recolhida: boolean,
 *   novosAgentes: Set<string>,
 *   agenteEstaSelecionado: (chave: string) => boolean,
 *   aoAlternarExpansao: (sessaoId: string, estavaRecolhida: boolean) => void,
 *   aoAlternarSelecaoDoAgente: (chave: string) => void,
 * }} opcoes
 * @returns {HTMLElement}
 */
export function createSessionElement({
  sessao,
  agoraMs,
  geradoEm,
  recolhida,
  novosAgentes,
  agenteEstaSelecionado,
  aoAlternarExpansao,
  aoAlternarSelecaoDoAgente,
}) {
  const sessaoId = safeText(sessao?.id);
  const { principal, secundario, dica } = sessionLabels(sessao);
  const agents = getSessionAgents(sessao);
  const listId = `sessao-agentes-${encodeURIComponent(sessaoId)}`;

  const article = document.createElement("article");
  article.className =
    sessao?.estado === "parada" ? "sessao sessao--parada" : "sessao";

  const header = document.createElement("button");
  header.type = "button";
  header.className = "sessao-cabecalho";
  header.dataset.focoId = `sessao:${sessaoId}`;
  header.title = dica;
  header.setAttribute("aria-expanded", recolhida ? "false" : "true");
  if (!recolhida && agents.length > 0) {
    header.setAttribute("aria-controls", listId);
  }

  const countText = sessionCountText(
    sessao,
    agents,
    recolhida,
    agoraMs
  );
  const labelParts = [principal];
  if (secundario) {
    labelParts.push(secundario);
  }
  labelParts.push(stateLabel(sessao?.estado), countText);
  header.setAttribute("aria-label", labelParts.join(", "));

  const identity = document.createElement("span");
  identity.className = "sessao-identificacao";

  const nameSpan = document.createElement("span");
  nameSpan.className = "sessao-nome";
  nameSpan.textContent = principal;
  identity.append(nameSpan);

  if (secundario) {
    const projectSpan = document.createElement("span");
    projectSpan.className = "sessao-projeto";
    projectSpan.textContent = secundario;
    identity.append(projectSpan);
  }

  const countSpan = document.createElement("span");
  countSpan.className = "sessao-contagem";
  countSpan.textContent = countText;

  header.append(identity, countSpan);
  header.addEventListener("click", () => {
    aoAlternarExpansao(sessaoId, recolhida);
  });

  article.append(header);

  if (recolhida) {
    return article;
  }

  article.append(createShareBar(agents));

  if (agents.length === 0) {
    return article;
  }

  const list = document.createElement("ul");
  list.id = listId;
  list.className = "arvore-agentes";

  for (const agente of agents) {
    const key = agentKey(sessaoId, safeText(agente?.id));
    list.append(
      createAgentNode({
        sessaoId,
        agente,
        agoraMs,
        geradoEm,
        selecionado: agenteEstaSelecionado(key),
        animarEntrada: novosAgentes.has(key),
        aoAlternarSelecao: aoAlternarSelecaoDoAgente,
      })
    );
  }

  article.append(list);
  return article;
}
