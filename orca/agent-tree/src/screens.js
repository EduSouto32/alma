/**
 * Controls the panel's screen states (loading, empty, error and success),
 * the header summary, and the preservation of focus and scroll of the details.
 */

import { errorMessage, overallSummaryText } from "./panelTexts.js";

/**
 * Captures the scroll position of the detail blocks before re-rendering.
 *
 * @param {ParentNode} sessionList
 * @returns {Map<string, number>}
 */
function captureDetailScrolls(sessionList) {
  const scrolls = new Map();
  const blocks = sessionList.querySelectorAll("[data-rolagem-bloco]");

  for (const block of blocks) {
    scrolls.set(block.dataset.rolagemBloco, block.scrollTop);
  }

  return scrolls;
}

/**
 * Restores the scroll position of the detail blocks after re-rendering.
 *
 * @param {ParentNode} sessionList
 * @param {Map<string, number>} scrolls
 */
function restoreDetailScrolls(sessionList, scrolls) {
  if (scrolls.size === 0) {
    return;
  }

  const blocks = sessionList.querySelectorAll("[data-rolagem-bloco]");
  for (const block of blocks) {
    const top = scrolls.get(block.dataset.rolagemBloco);
    if (typeof top === "number" && top > 0) {
      block.scrollTop = top;
    }
  }
}

/**
 * Restores focus to the element identified by `data-foco-id`, if it still exists.
 *
 * @param {ParentNode} sessionList
 * @param {string|null} previousFocus
 */
function restoreFocus(sessionList, previousFocus) {
  if (previousFocus === null) {
    return;
  }

  const target = sessionList.querySelector(
    `[data-foco-id="${CSS.escape(previousFocus)}"]`
  );
  if (target instanceof HTMLElement) {
    target.focus({ preventScroll: true });
  }
}

/**
 * Creates the screen controller bound to the panel's document.
 *
 * @param {Document} [doc]
 */
export function createScreenController(doc = document) {
  const elementos = {
    resumoGeral: doc.getElementById("resumo-geral"),
    estadoCarregando: doc.getElementById("estado-carregando"),
    estadoVazio: doc.getElementById("estado-vazio"),
    estadoErro: doc.getElementById("estado-erro"),
    erroMensagem: doc.getElementById("erro-mensagem"),
    botaoTentarNovamente: doc.getElementById("botao-tentar-novamente"),
    estadoSucesso: doc.getElementById("estado-sucesso"),
    listaSessoes: doc.getElementById("lista-sessoes"),
  };

  /**
   * Switches which screen-state section is visible.
   *
   * @param {"carregando"|"vazio"|"erro"|"sucesso"} screen
   */
  function showScreen(screen) {
    elementos.estadoCarregando.hidden = screen !== "carregando";
    elementos.estadoVazio.hidden = screen !== "vazio";
    elementos.estadoErro.hidden = screen !== "erro";
    elementos.estadoSucesso.hidden = screen !== "sucesso";
  }

  function atualizarResumo(sessoes) {
    elementos.resumoGeral.textContent = overallSummaryText(sessoes);
  }

  function mostrarCarregando() {
    showScreen("carregando");
  }

  function mostrarVazio() {
    elementos.listaSessoes.replaceChildren();
    showScreen("vazio");
  }

  /**
   * Shows the error state with a safe message and a retry button.
   *
   * @param {unknown} error
   */
  function mostrarErro(error) {
    elementos.resumoGeral.textContent = "";
    elementos.erroMensagem.textContent = errorMessage(error);
    showScreen("erro");
  }

  /**
   * Replaces the tree content while preserving the focus and scroll of the details.
   *
   * @param {DocumentFragment} fragment
   */
  function mostrarSucesso(fragment) {
    const previousFocus = doc.activeElement?.dataset?.focoId ?? null;
    const previousScrolls = captureDetailScrolls(
      elementos.listaSessoes
    );

    elementos.listaSessoes.replaceChildren(fragment);
    showScreen("sucesso");
    restoreDetailScrolls(elementos.listaSessoes, previousScrolls);
    restoreFocus(elementos.listaSessoes, previousFocus);
  }

  function aoTentarNovamente(callback) {
    elementos.botaoTentarNovamente.addEventListener("click", callback);
  }

  return {
    conteinerDaLista: elementos.listaSessoes,
    atualizarResumo,
    mostrarCarregando,
    mostrarVazio,
    mostrarErro,
    mostrarSucesso,
    aoTentarNovamente,
  };
}
