const STATE_LABELS = {
  rodando: "Running",
  pronto: "Ready",
  bloqueado: "Blocked",
  "falta-contexto": "Missing context",
  interrompido: "Interrupted",
};

export function toMs(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 0 && value < 1e11 ? value * 1000 : value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const ms = Date.parse(value);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

export function formatDuration(start, end, nowMs = Date.now()) {
  const startMs = toMs(start);
  if (startMs === null) return "—";
  const endMs = end !== null && end !== undefined ? toMs(end) : nowMs;
  if (endMs === null) return "—";

  const totalSec = Math.max(0, Math.floor((endMs - startMs) / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  if (totalSec < 3600) {
    const min = Math.floor(totalSec / 60);
    const sec = String(totalSec % 60).padStart(2, "0");
    return `${min}m ${sec}s`;
  }
  const hours = Math.floor(totalSec / 3600);
  const min = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
  return `${hours}h ${min}m`;
}

export function formatAction(action) {
  if (!action || typeof action !== "object") return "";
  const tool = String(action.ferramenta ?? "").trim();
  const target = String(action.alvo ?? "").trim();
  return target ? `${tool} ${target}`.trim() : tool;
}

export function stateLabelText(state) {
  return STATE_LABELS[state] ?? String(state ?? "Unknown");
}

export function isErrorState(state) {
  return state === "bloqueado" || state === "falta-contexto";
}

export function isCompletedState(state) {
  return state === "pronto" || state === "interrompido";
}

export function normalizeAi(ai) {
  return ai === "gemini" ? "gemini" : "claude";
}

export function chooseInitialSession(sessions) {
  if (!Array.isArray(sessions) || sessions.length === 0) return null;
  const sorted = [...sessions].sort((a, b) => {
    const msA = toMs(a.ultimaAtividade) ?? -Infinity;
    const msB = toMs(b.ultimaAtividade) ?? -Infinity;
    return msB - msA;
  });
  const working = sorted.find((session) => session.estado === "trabalhando");
  return (working ?? sorted[0]).id;
}

export function sortAgents(agents) {
  if (!Array.isArray(agents)) return [];
  return [...agents].sort((a, b) => {
    const msA = toMs(a.inicio) ?? Infinity;
    const msB = toMs(b.inicio) ?? Infinity;
    return msA - msB;
  });
}

export function toolsSummary(tools) {
  const total = typeof tools === "number"
    ? tools
    : Array.isArray(tools)
      ? tools.length
      : null;
  if (total === null || !Number.isFinite(total)) return "";
  return `${total} ${total === 1 ? "tool" : "tools"}`;
}

export function sessionLabelParts(session) {
  const title = typeof session?.titulo === "string" ? session.titulo.trim() : "";
  const name = typeof session?.nome === "string" ? session.nome.trim() : "";
  if (title) {
    return { principal: title, secundario: name };
  }
  return { principal: name || String(session?.id ?? ""), secundario: "" };
}
