import {
  isErrorState,
  formatDuration,
  normalizeAi,
  toolsSummary,
  stateLabelText,
} from "./format.js";

function createSection(labelText, contentEl) {
  const section = document.createElement("section");
  section.className = "gaveta-secao";

  const label = document.createElement("h3");
  label.className = "gaveta-rotulo";
  label.textContent = labelText;

  section.append(label, contentEl);
  return section;
}

function updatePre(element, value, emptyText) {
  const hasContent = typeof value === "string" && value.trim() !== "";
  const text = hasContent ? value : emptyText;
  element.classList.toggle("gaveta-vazio", !hasContent);
  if (element.textContent !== text) {
    element.textContent = text;
  }
}

export function createDrawer(element, { aoFechar }) {
  let originFocus = null;

  const topBar = document.createElement("div");
  topBar.className = "gaveta-topo";

  const titleBlock = document.createElement("div");
  titleBlock.className = "gaveta-titulo-bloco";

  const dot = document.createElement("span");
  dot.setAttribute("aria-hidden", "true");

  const title = document.createElement("h2");
  title.className = "gaveta-titulo";

  titleBlock.append(dot, title);

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "gaveta-fechar";
  closeButton.setAttribute("aria-label", "Close details");
  closeButton.textContent = "×";

  topBar.append(titleBlock, closeButton);

  const meta = document.createElement("div");
  meta.className = "gaveta-meta";
  const stateEl = document.createElement("span");
  const modelEl = document.createElement("span");
  const durationEl = document.createElement("span");
  const toolsEl = document.createElement("span");
  meta.append(stateEl, modelEl, durationEl, toolsEl);

  const body = document.createElement("div");
  body.className = "gaveta-corpo";

  const descriptionEl = document.createElement("p");
  descriptionEl.className = "gaveta-descricao";

  const taskEl = document.createElement("pre");
  taskEl.className = "gaveta-pre";

  const outputEl = document.createElement("pre");
  outputEl.className = "gaveta-pre";

  body.append(
    createSection("Description", descriptionEl),
    createSection("Task", taskEl),
    createSection("Output", outputEl),
  );

  element.replaceChildren(topBar, meta, body);

  function fill(agente, nowMs) {
    const ai = normalizeAi(agente.ia);
    const running = agente.estado === "rodando";

    dot.className = `ponto ponto-${ai}`;
    title.textContent = agente.tipo || "Agent";

    stateEl.textContent = stateLabelText(agente.estado);
    stateEl.className = isErrorState(agente.estado) ? "gaveta-estado-erro" : "";

    const modelText = agente.modelo ? `${ai} · ${agente.modelo}` : ai;
    modelEl.textContent = modelText;

    durationEl.textContent = formatDuration(agente.inicio, running ? null : agente.fim, nowMs);

    const summary = toolsSummary(agente.ferramentas);
    toolsEl.textContent = summary;
    toolsEl.hidden = summary === "";

    descriptionEl.textContent = agente.descricao || "No description.";
    updatePre(taskEl, agente.tarefa, "No task recorded.");
    updatePre(
      outputEl,
      agente.retorno,
      running ? "Running..." : "No output recorded.",
    );
  }

  function fechar({ devolverFoco = false } = {}) {
    if (element.hidden) return;
    element.hidden = true;
    const target = originFocus;
    originFocus = null;
    aoFechar();
    if (devolverFoco && target && target.isConnected) {
      target.focus();
    }
  }

  closeButton.addEventListener("click", () => fechar({ devolverFoco: true }));

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !element.hidden) {
      event.preventDefault();
      fechar({ devolverFoco: true });
    }
  });

  return {
    abrir(agente, nowMs, origin = null) {
      originFocus = origin;
      fill(agente, nowMs);
      element.hidden = false;
    },
    atualizar(agente, nowMs) {
      if (element.hidden) return;
      fill(agente, nowMs);
    },
    atualizarTempo(agente, nowMs) {
      if (element.hidden || agente.estado !== "rodando") return;
      durationEl.textContent = formatDuration(agente.inicio, null, nowMs);
    },
    fechar,
    obterLarguraVisivel() {
      return element.hidden ? 0 : element.getBoundingClientRect().width;
    },
  };
}
