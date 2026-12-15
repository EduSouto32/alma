import { sessionLabelParts } from "./format.js";

export function createChipBand(container, onSelect) {
  const buttonMap = new Map();

  function createChip(session) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip-sessao";
    button.dataset.sessaoId = session.id;

    const dot = document.createElement("span");
    dot.className = "ponto";
    dot.setAttribute("aria-hidden", "true");

    const title = document.createElement("span");
    title.className = "chip-titulo";

    const project = document.createElement("span");
    project.className = "chip-projeto";

    const count = document.createElement("span");
    count.className = "chip-contagem";

    button.append(dot, title, project, count);
    button.addEventListener("click", () => onSelect(session.id));

    return { botao: button, ponto: dot, titulo: title, projeto: project, contagem: count };
  }

  function updateChip(record, session, active) {
    const working = session.estado === "trabalhando";
    const total = Array.isArray(session.agentes) ? session.agentes.length : 0;
    const { principal, secundario } = sessionLabelParts(session);
    const stateText = working ? "working" : "idle";
    const fullLabel = secundario ? `${principal} · ${secundario}` : principal;

    record.botao.classList.toggle("chip-ativo", active);
    record.botao.setAttribute("aria-pressed", String(active));
    record.botao.title = `${fullLabel} — ${stateText} (${total})`;
    record.ponto.classList.toggle("ponto-trabalhando", working);

    if (record.titulo.textContent !== principal) {
      record.titulo.textContent = principal;
    }
    record.projeto.hidden = secundario === "";
    if (record.projeto.textContent !== secundario) {
      record.projeto.textContent = secundario;
    }
    const countText = String(total);
    if (record.contagem.textContent !== countText) {
      record.contagem.textContent = countText;
    }
  }

  return {
    renderizar(sessions, activeSessionId) {
      const currentIds = new Set(sessions.map((s) => s.id));
      for (const [id, record] of buttonMap.entries()) {
        if (!currentIds.has(id)) {
          record.botao.remove();
          buttonMap.delete(id);
        }
      }

      let cursor = container.firstElementChild;
      for (const session of sessions) {
        let record = buttonMap.get(session.id);
        if (!record) {
          record = createChip(session);
          buttonMap.set(session.id, record);
        }
        updateChip(record, session, session.id === activeSessionId);

        if (record.botao !== cursor) {
          container.insertBefore(record.botao, cursor);
        } else {
          cursor = cursor.nextElementSibling;
        }
      }
    },
    limpar() {
      buttonMap.clear();
      container.replaceChildren();
    },
  };
}
