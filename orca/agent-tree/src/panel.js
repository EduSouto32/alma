/**
 * Panel entry point: initializes and connects state, screens, rendering,
 * the clock and communication with the Orca plugin worker.
 */

import { createSessionElement } from "./drawSession.js";
import { createPanelState } from "./panelState.js";
import { createClock } from "./clock.js";
import { createScreenController } from "./screens.js";

/**
 * Gets the plugin channel in the Orca environment.
 *
 * @returns {{ request: Function, on: Function } | null}
 */
function getOrcaPlugin() {
  const plugin = globalThis.orca?.plugin;
  if (
    plugin &&
    typeof plugin.request === "function" &&
    typeof plugin.on === "function"
  ) {
    return plugin;
  }

  return null;
}

function initialize() {
  const screens = createScreenController();
  const state = createPanelState();
  const clock = createClock(screens.conteinerDaLista);
  let cancelSubscription = null;

  function aoAlternarExpansao(sessaoId, estavaRecolhida) {
    state.alternarExpansaoDaSessao(sessaoId, estavaRecolhida);
    renderTree(new Set());
  }

  function aoAlternarSelecaoDoAgente(chave) {
    state.alternarSelecaoDoAgente(chave);
    renderTree(new Set());
  }

  /**
   * Renders the current set of sessions while preserving the focus and scroll of the details.
   *
   * @param {Set<string>} novosAgentes
   */
  function renderTree(novosAgentes) {
    const sessions = state.obterSessoes();
    screens.atualizarResumo(sessions);

    if (sessions.length === 0) {
      clock.parar();
      screens.mostrarVazio();
      return;
    }

    const agoraMs = Date.now();
    const geradoEm = state.obterGeradoEm();
    const fragment = document.createDocumentFragment();

    for (const sessao of sessions) {
      fragment.append(
        createSessionElement({
          sessao,
          agoraMs,
          geradoEm,
          recolhida: state.sessaoEstaRecolhida(sessao),
          novosAgentes,
          agenteEstaSelecionado: state.agenteEstaSelecionado,
          aoAlternarExpansao,
          aoAlternarSelecaoDoAgente,
        })
      );
    }

    screens.mostrarSucesso(fragment);
    clock.sincronizar();
  }

  function aplicarDados(data) {
    const novosAgentes = state.aplicarDados(data);
    renderTree(novosAgentes);
  }

  function showError(error) {
    clock.parar();
    screens.mostrarErro(error);
  }

  /**
   * Ensures a single subscription to the plugin's update event.
   *
   * @param {{ on: Function }} plugin
   */
  function ensureSubscription(plugin) {
    if (cancelSubscription !== null) {
      return;
    }

    const result = plugin.on("arvore.mudou", (data) => {
      aplicarDados(data);
    });

    cancelSubscription = typeof result === "function" ? result : () => {};
  }

  /**
   * Requests the initial state of the tree from the plugin worker.
   */
  async function loadTree() {
    screens.mostrarCarregando();

    const plugin = getOrcaPlugin();
    if (!plugin) {
      showError("Orca plugin API is unavailable in this context.");
      return;
    }

    ensureSubscription(plugin);

    try {
      const data = await plugin.request("arvore.get");
      aplicarDados(data);
    } catch (error) {
      showError(error);
    }
  }

  screens.aoTentarNovamente(() => {
    void loadTree();
  });

  window.addEventListener("beforeunload", () => {
    clock.parar();
    if (typeof cancelSubscription === "function") {
      cancelSubscription();
    }
  });

  void loadTree();
}

initialize();
