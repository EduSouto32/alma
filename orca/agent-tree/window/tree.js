import { createCurveLayer } from "./curves.js";
import {
  isCompletedState,
  isErrorState,
  formatAction,
  formatDuration,
  normalizeAi,
  stateLabelText,
  sessionLabelParts,
} from "./format.js";

export function createTreeRenderer({ camadaCurvas, camadaCartoes, aoSelecionarAgente }) {
  const curveLayer = createCurveLayer(camadaCurvas);
  const cardMap = new Map();
  let sessionCard = null;

  function ensureSessionCard() {
    if (sessionCard) return sessionCard;
    const root = document.createElement("div");
    root.className = "cartao-sessao";

    const topBar = document.createElement("div");
    topBar.className = "cartao-sessao-topo";

    const dot = document.createElement("span");
    dot.className = "ponto";
    dot.setAttribute("aria-hidden", "true");

    const title = document.createElement("span");
    title.className = "cartao-sessao-titulo";

    topBar.append(dot, title);

    const project = document.createElement("div");
    project.className = "cartao-sessao-projeto";

    const meta = document.createElement("div");
    meta.className = "cartao-sessao-meta";

    root.append(topBar, project, meta);
    camadaCartoes.append(root);
    sessionCard = { raiz: root, ponto: dot, titulo: title, projeto: project, meta };
    return sessionCard;
  }

  function updateSessionCard(sessionBlock) {
    const record = ensureSessionCard();
    const { dados, x, y } = sessionBlock;
    const working = dados.estado === "trabalhando";
    const agents = Array.isArray(dados.agentes) ? dados.agentes : [];
    const running = agents.filter((a) => a.estado === "rodando").length;
    const { principal, secundario } = sessionLabelParts(dados);

    record.raiz.style.left = `${x}px`;
    record.raiz.style.top = `${y}px`;
    record.raiz.title = secundario ? `${principal} · ${secundario}` : principal;
    record.ponto.classList.toggle("ponto-trabalhando", working);
    record.titulo.textContent = principal;
    record.projeto.hidden = secundario === "";
    record.projeto.textContent = secundario;

    const totalText = `${agents.length} ${agents.length === 1 ? "agent" : "agents"}`;
    const parts = [working ? "working" : "idle"];
    if (running > 0) parts.push(`${running} running`);
    parts.push(totalText);
    record.meta.textContent = parts.join(" · ");
  }

  function createAgentCard(agentId) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cartao-agente";
    button.dataset.agenteId = agentId;

    const header = document.createElement("div");
    header.className = "agente-cabecalho";

    const dot = document.createElement("span");
    dot.setAttribute("aria-hidden", "true");

    const type = document.createElement("span");
    type.className = "agente-tipo";

    const time = document.createElement("span");
    time.className = "agente-tempo";

    header.append(dot, type, time);

    const description = document.createElement("p");
    description.className = "agente-descricao";

    const actions = document.createElement("ul");
    actions.className = "agente-acoes";

    button.append(header, description, actions);
    button.addEventListener("click", () => aoSelecionarAgente(agentId, button));

    return { botao: button, ponto: dot, tipo: type, tempo: time, descricao: description, acoes: actions };
  }

  function updateAgentCard(record, node, selected, nowMs) {
    const { agente, x, y } = node;
    const ai = normalizeAi(agente.ia);
    const running = agente.estado === "rodando";

    record.botao.style.left = `${x}px`;
    record.botao.style.top = `${y}px`;
    record.botao.classList.toggle("estado-erro", isErrorState(agente.estado));
    record.botao.classList.toggle("estado-concluido", isCompletedState(agente.estado));
    record.botao.classList.toggle("selecionado", selected);
    record.botao.setAttribute("aria-pressed", String(selected));
    record.botao.setAttribute("aria-label", `${agente.tipo || "Agent"}, ${stateLabelText(agente.estado)}, ${agente.descricao || "no description"}`);

    record.ponto.className = `ponto ponto-${ai}`;
    record.tipo.textContent = agente.tipo || "Agent";
    record.tempo.textContent = formatDuration(agente.inicio, running ? null : agente.fim, nowMs);
    record.descricao.textContent = agente.descricao || "No description";

    const latest = Array.isArray(agente.acoes) ? agente.acoes.slice(-3) : [];
    const items = [];
    for (const action of latest) {
      const text = formatAction(action);
      if (!text) continue;
      const li = document.createElement("li");
      li.className = "agente-acao";
      li.textContent = text;
      items.push(li);
    }
    record.acoes.replaceChildren(...items);
  }

  return {
    renderizar(layout, selectedAgentId, nowMs) {
      curveLayer.renderizar(layout);
      updateSessionCard(layout.sessao);

      const currentIds = new Set(layout.nos.map((n) => n.agente.id));
      for (const [id, record] of cardMap.entries()) {
        if (!currentIds.has(id)) {
          record.botao.remove();
          cardMap.delete(id);
        }
      }

      let cursor = sessionCard.raiz.nextElementSibling;
      for (const node of layout.nos) {
        let record = cardMap.get(node.agente.id);
        if (!record) {
          record = createAgentCard(node.agente.id);
          cardMap.set(node.agente.id, record);
        }
        updateAgentCard(record, node, node.agente.id === selectedAgentId, nowMs);

        if (record.botao !== cursor) {
          camadaCartoes.insertBefore(record.botao, cursor);
        } else {
          cursor = cursor.nextElementSibling;
        }
      }
    },
    atualizarTempos(agents, nowMs) {
      for (const agente of agents) {
        if (agente.estado !== "rodando") continue;
        const record = cardMap.get(agente.id);
        if (record) {
          record.tempo.textContent = formatDuration(agente.inicio, null, nowMs);
        }
      }
    },
    limpar() {
      curveLayer.limpar();
      cardMap.clear();
      sessionCard = null;
      camadaCartoes.replaceChildren();
    },
  };
}
