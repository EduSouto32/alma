const ROTULOS_ESTADO = {
  rodando: "Rodando",
  pronto: "Pronto",
  bloqueado: "Bloqueado",
  "falta-contexto": "Falta contexto",
  interrompido: "Interrompido",
};

export function toMs(valor) {
  if (typeof valor === "number" && Number.isFinite(valor)) {
    return valor > 0 && valor < 1e11 ? valor * 1000 : valor;
  }
  if (typeof valor === "string" && valor.trim() !== "") {
    const ms = Date.parse(valor);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

export function formatDuration(inicio, fim, agoraMs = Date.now()) {
  const inicioMs = toMs(inicio);
  if (inicioMs === null) return "—";
  const fimMs = fim !== null && fim !== undefined ? toMs(fim) : agoraMs;
  if (fimMs === null) return "—";

  const totalSeg = Math.max(0, Math.floor((fimMs - inicioMs) / 1000));
  if (totalSeg < 60) return `${totalSeg}s`;
  if (totalSeg < 3600) {
    const min = Math.floor(totalSeg / 60);
    const seg = String(totalSeg % 60).padStart(2, "0");
    return `${min}m ${seg}s`;
  }
  const horas = Math.floor(totalSeg / 3600);
  const min = String(Math.floor((totalSeg % 3600) / 60)).padStart(2, "0");
  return `${horas}h ${min}m`;
}

export function formatAction(acao) {
  if (!acao || typeof acao !== "object") return "";
  const ferramenta = String(acao.ferramenta ?? "").trim();
  const alvo = String(acao.alvo ?? "").trim();
  return alvo ? `${ferramenta} ${alvo}`.trim() : ferramenta;
}

export function stateLabelText(estado) {
  return ROTULOS_ESTADO[estado] ?? String(estado ?? "Desconhecido");
}

export function isErrorState(estado) {
  return estado === "bloqueado" || estado === "falta-contexto";
}

export function isCompletedState(estado) {
  return estado === "pronto" || estado === "interrompido";
}

export function normalizeAi(ia) {
  return ia === "gemini" ? "gemini" : "claude";
}

export function chooseInitialSession(sessoes) {
  if (!Array.isArray(sessoes) || sessoes.length === 0) return null;
  const ordenadas = [...sessoes].sort((a, b) => {
    const msA = toMs(a.ultimaAtividade) ?? -Infinity;
    const msB = toMs(b.ultimaAtividade) ?? -Infinity;
    return msB - msA;
  });
  const trabalhando = ordenadas.find((sessao) => sessao.estado === "trabalhando");
  return (trabalhando ?? ordenadas[0]).id;
}

export function sortAgents(agentes) {
  if (!Array.isArray(agentes)) return [];
  return [...agentes].sort((a, b) => {
    const msA = toMs(a.inicio) ?? Infinity;
    const msB = toMs(b.inicio) ?? Infinity;
    return msA - msB;
  });
}

export function toolsSummary(ferramentas) {
  const total = typeof ferramentas === "number"
    ? ferramentas
    : Array.isArray(ferramentas)
      ? ferramentas.length
      : null;
  if (total === null || !Number.isFinite(total)) return "";
  return `${total} ${total === 1 ? "ferramenta" : "ferramentas"}`;
}

export function sessionLabelParts(sessao) {
  const titulo = typeof sessao?.titulo === "string" ? sessao.titulo.trim() : "";
  const nome = typeof sessao?.nome === "string" ? sessao.nome.trim() : "";
  if (titulo) {
    return { principal: titulo, secundario: nome };
  }
  return { principal: nome || String(sessao?.id ?? ""), secundario: "" };
}
