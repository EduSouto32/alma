/**
 * Draws an agent node (row and detail panel) in the tree.
 */

import { duracao, stateLabel } from "./treeDrawing.js";
import {
  agentKey,
  normalizeAgentState,
  normalizeAi,
  toMilliseconds,
  agentTimeMs,
  safeText,
} from "./normalizeData.js";
import {
  agentAccessibleLabel,
  agentMetadataText,
} from "./panelTexts.js";

function createSpan(className, text) {
  const element = document.createElement("span");
  element.className = className;
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

/** Creates a monospaced text block with its own scrolling for the task or the output. */
function createDetailSection(label, content, emptyText, blockType) {
  const section = document.createElement("div");
  section.className = "agente-secao";

  const title = document.createElement("p");
  title.className = "agente-secao-rotulo";
  title.textContent = label;

  const text = safeText(content).trim();
  const pre = document.createElement("pre");
  pre.className =
    text.length > 0
      ? "agente-bloco-mono"
      : "agente-bloco-mono agente-bloco-mono--vazio";
  pre.dataset.rolagemBloco = blockType;
  pre.tabIndex = 0;
  pre.setAttribute("aria-label", label);
  pre.textContent = text.length > 0 ? text : emptyText;

  section.append(title, pre);
  return section;
}

/** Creates the expandable panel with an agent's metadata, task and output. */
function createAgentDetail(agent, detailId, key, normalizedState) {
  const detail = document.createElement("div");
  detail.id = detailId;
  detail.className = "agente-detalhe";

  const metadata = agentMetadataText(agent);
  if (metadata.length > 0) {
    const info = document.createElement("p");
    info.className = "agente-detalhe-info";
    info.textContent = metadata;
    detail.append(info);
  }

  const emptyReturnText =
    normalizedState === "rodando"
      ? "Waiting for output..."
      : "No output recorded.";

  detail.append(
    createDetailSection("Task", agent?.tarefa, "No task recorded.", `tarefa:${key}`),
    createDetailSection("Output", agent?.retorno, emptyReturnText, `retorno:${key}`)
  );

  return detail;
}

/**
 * Creates the list element of an agent in the tree.
 *
 * @param {{
 *   sessaoId: string,
 *   agente: object,
 *   agoraMs: number,
 *   geradoEm: number|string|null,
 *   selecionado: boolean,
 *   animarEntrada: boolean,
 *   aoAlternarSelecao: (chave: string) => void,
 * }} opcoes
 * @returns {HTMLLIElement}
 */
export function createAgentNode({
  sessaoId,
  agente,
  agoraMs,
  geradoEm,
  selecionado,
  animarEntrada,
  aoAlternarSelecao,
}) {
  const agentId = safeText(agente?.id);
  const key = agentKey(sessaoId, agentId);
  const normalizedAi = normalizeAi(agente?.ia);
  const normalizedState = normalizeAgentState(agente?.estado);
  const detailId = `detalhe-${encodeURIComponent(key)}`;

  const item = document.createElement("li");
  item.className = "agente-no";
  item.dataset.ia = normalizedAi;
  item.dataset.estado = normalizedState;

  if (selecionado) {
    item.classList.add("agente-no--selecionado");
  }

  if (animarEntrada) {
    item.classList.add("agente-no--nova");
  }

  const block = document.createElement("div");
  block.className = "agente-bloco";

  const typeText = safeText(agente?.tipo).trim() || "agent";
  const descriptionText = safeText(agente?.descricao).trim();
  const stateLabelText = stateLabel(normalizedState);
  const formattedTime = duracao(agentTimeMs(agente, agoraMs, geradoEm));

  const rowButton = document.createElement("button");
  rowButton.type = "button";
  rowButton.className = "agente-linha";
  rowButton.dataset.focoId = `agente:${key}`;
  rowButton.setAttribute("aria-expanded", selecionado ? "true" : "false");
  if (selecionado) {
    rowButton.setAttribute("aria-controls", detailId);
  }
  rowButton.setAttribute(
    "aria-label",
    agentAccessibleLabel({
      tipoTexto: typeText,
      iaNormalizada: normalizedAi,
      descricaoTexto: descriptionText,
      stateLabelText,
      tempoFormatado: formattedTime,
    })
  );

  const dot = createSpan("agente-ponto");
  dot.setAttribute("aria-hidden", "true");

  const type = createSpan("agente-tipo", typeText);

  const description = createSpan("agente-descricao", descriptionText);
  if (descriptionText.length > 0) {
    description.title = descriptionText;
  }

  const meta = createSpan("agente-meta");
  const stateSpan = createSpan("agente-estado", stateLabelText);
  const timeSpan = createSpan("agente-tempo", formattedTime);

  const startMs = toMilliseconds(agente?.inicio);
  if (normalizedState === "rodando" && startMs !== null && agente?.fim == null) {
    timeSpan.dataset.tempoRodando = String(startMs);
  }

  meta.append(stateSpan, timeSpan);
  rowButton.append(dot, type, description, meta);

  rowButton.addEventListener("click", () => {
    aoAlternarSelecao(key);
  });

  block.append(rowButton);

  if (selecionado) {
    block.append(
      createAgentDetail(agente, detailId, key, normalizedState)
    );
  }

  item.append(block);
  return item;
}
