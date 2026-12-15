import { createTreeRenderer } from "./tree.js";
import { createCamera } from "./camera.js";
import { createChipBand } from "./chips.js";
import { createDataSource } from "./data.js";
import { chooseInitialSession } from "./format.js";
import { createDrawer } from "./drawer.js";
import { calculateTreeLayout } from "./layout.js";

const mainArea = document.querySelector(".area-principal");
const quadro = document.getElementById("quadro");
const palco = document.getElementById("palco");
const camadaCurvas = document.getElementById("camada-curvas");
const camadaCartoes = document.getElementById("camada-cartoes");
const chipBarEl = document.getElementById("faixa-chips");
const drawerEl = document.getElementById("gaveta");
const stateScreen = document.getElementById("estado-tela");
const stateMessage = document.getElementById("estado-mensagem");
const retryStateButton = document.getElementById("botao-tentar-estado");
const errorNotice = document.getElementById("aviso-erro");
const errorNoticeText = document.getElementById("aviso-erro-texto");
const retryNoticeButton = document.getElementById("botao-tentar-aviso");
const fitButton = document.getElementById("botao-ajustar");

let sessions = [];
let activeSessionId = null;
let selectedAgentId = null;
let currentLayout = null;
let hasLoadedOnce = false;

function getActiveSession() {
  return sessions.find((s) => s.id === activeSessionId) ?? null;
}

function getSelectedAgent() {
  const session = getActiveSession();
  if (!session || !Array.isArray(session.agentes)) return null;
  return session.agentes.find((a) => a.id === selectedAgentId) ?? null;
}

function showStateScreen(kind, message = "") {
  const active = kind !== null;
  stateScreen.hidden = !active;
  stateScreen.classList.toggle("erro", kind === "erro");
  stateMessage.textContent = message;
  retryStateButton.hidden = kind !== "erro";
  palco.hidden = active;
  fitButton.disabled = active;
}

function showErrorNotice(message) {
  const active = Boolean(message);
  errorNotice.hidden = !active;
  errorNoticeText.textContent = message || "";
}

const camera = createCamera({
  quadro,
  palco,
  aoRedimensionar() {
    if (getActiveSession()) {
      renderCurrent({ deveAjustar: true });
    }
  },
});

const drawer = createDrawer(drawerEl, {
  aoFechar() {
    mainArea.classList.remove("gaveta-aberta");
    if (selectedAgentId !== null) {
      selectedAgentId = null;
      if (currentLayout) {
        tree.renderizar(currentLayout, null, Date.now());
      }
    }
  },
});

const chipBand = createChipBand(chipBarEl, (id) => {
  if (id === activeSessionId) {
    fitCamera();
    return;
  }
  activeSessionId = id;
  selectedAgentId = null;
  drawer.fechar();
  renderCurrent({ deveAjustar: true });
});

const tree = createTreeRenderer({
  camadaCurvas,
  camadaCartoes,
  aoSelecionarAgente(agentId, originButton) {
    selectedAgentId = agentId;
    const agent = getSelectedAgent();
    if (!agent) return;
    const nowMs = Date.now();
    drawer.abrir(agent, nowMs, originButton);
    mainArea.classList.add("gaveta-aberta");
    if (currentLayout) {
      tree.renderizar(currentLayout, selectedAgentId, nowMs);
    }
  },
});

function fitCamera() {
  if (!currentLayout) return;
  const offset = window.innerWidth > 640 ? drawer.obterLarguraVisivel() : 0;
  camera.ajustar(currentLayout.caixa, offset);
}

function renderCurrent({ deveAjustar = false } = {}) {
  const nowMs = Date.now();
  chipBand.renderizar(sessions, activeSessionId);

  const session = getActiveSession();
  if (!session) {
    currentLayout = null;
    tree.limpar();
    drawer.fechar();
    showStateScreen("vazio", "No sessions with agents in the last 6 hours");
    return;
  }

  showStateScreen(null);
  currentLayout = calculateTreeLayout(session, camera.obterLarguraUtil());
  tree.renderizar(currentLayout, selectedAgentId, nowMs);

  if (selectedAgentId !== null) {
    const agent = getSelectedAgent();
    if (agent) {
      drawer.atualizar(agent, nowMs);
    } else {
      selectedAgentId = null;
      drawer.fechar();
    }
  }

  if (deveAjustar) {
    requestAnimationFrame(() => fitCamera());
  }
}

const dataSource = createDataSource({
  intervaloMs: 2000,
  aoReceber(data) {
    hasLoadedOnce = true;
    showErrorNotice(null);
    sessions = data.sessoes;

    const previousId = activeSessionId;
    if (!activeSessionId || !sessions.some((s) => s.id === activeSessionId)) {
      activeSessionId = chooseInitialSession(sessions);
    }

    const sessionChanged = activeSessionId !== previousId;
    if (sessionChanged) {
      selectedAgentId = null;
      drawer.fechar();
    }

    renderCurrent({ deveAjustar: sessionChanged });
  },
  aoErro(message) {
    if (!hasLoadedOnce) {
      chipBand.limpar();
      tree.limpar();
      drawer.fechar();
      currentLayout = null;
      showStateScreen("erro", message);
      return;
    }
    showErrorNotice(message);
  },
});

function retry() {
  if (!hasLoadedOnce) {
    showStateScreen("carregando", "Loading sessions...");
  } else {
    showErrorNotice(null);
  }
  dataSource.tentarDeNovo();
}

fitButton.addEventListener("click", fitCamera);
retryStateButton.addEventListener("click", retry);
retryNoticeButton.addEventListener("click", retry);

setInterval(() => {
  const session = getActiveSession();
  if (!session || !Array.isArray(session.agentes)) return;
  const nowMs = Date.now();
  tree.atualizarTempos(session.agentes, nowMs);
  const agent = getSelectedAgent();
  if (agent) {
    drawer.atualizarTempo(agent, nowMs);
  }
}, 1000);

showStateScreen("carregando", "Loading sessions...");
dataSource.iniciar();
