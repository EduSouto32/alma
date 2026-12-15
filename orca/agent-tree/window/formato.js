const ROTULOS_ESTADO = {
  rodando: "Rodando",
  pronto: "Pronto",
  bloqueado: "Bloqueado",
  "falta-contexto": "Falta contexto",
  interrompido: "Interrompido",
};

export function paraMs(valor) {
  if (typeof valor === "number" && Number.isFinite(valor)) {
    return valor > 0 && valor < 1e11 ? valor * 1000 : valor;
  }
  if (typeof valor === "string" && valor.trim() !== "") {
    const ms = Date.parse(valor);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

export function formatarDuracao(inicio, fim, agoraMs = Date.now()) {
  const inicioMs = paraMs(inicio);
  if (inicioMs === null) return "—";
  const fimMs = fim !== null && fim !== undefined ? paraMs(fim) : agoraMs;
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

export function formatarAcao(acao) {
  if (!acao || typeof acao !== "object") return "";
  const ferramenta = String(acao.ferramenta ?? "").trim();
  const alvo = String(acao.alvo ?? "").trim();
  return alvo ? `${ferramenta} ${alvo}`.trim() : ferramenta;
}

export function rotuloEstado(estado) {
  return ROTULOS_ESTADO[estado] ?? String(estado ?? "Desconhecido");
}

export function ehEstadoErro(estado) {
  return estado === "bloqueado" || estado === "falta-contexto";
}

export function ehEstadoConcluido(estado) {
  return estado === "pronto" || estado === "interrompido";
}

export function normalizarIa(ia) {
  return ia === "gemini" ? "gemini" : "claude";
}

export function escolherSessaoInicial(sessoes) {
  if (!Array.isArray(sessoes) || sessoes.length === 0) return null;
  const ordenadas = [...sessoes].sort((a, b) => {
    const msA = paraMs(a.ultimaAtividade) ?? -Infinity;
    const msB = paraMs(b.ultimaAtividade) ?? -Infinity;
    return msB - msA;
  });
  const trabalhando = ordenadas.find((sessao) => sessao.estado === "trabalhando");
  return (trabalhando ?? ordenadas[0]).id;
}

export function ordenarAgentes(agentes) {
  if (!Array.isArray(agentes)) return [];
  return [...agentes].sort((a, b) => {
    const msA = paraMs(a.inicio) ?? Infinity;
    const msB = paraMs(b.inicio) ?? Infinity;
    return msA - msB;
  });
}

export function resumoFerramentas(ferramentas) {
  const total = typeof ferramentas === "number"
    ? ferramentas
    : Array.isArray(ferramentas)
      ? ferramentas.length
      : null;
  if (total === null || !Number.isFinite(total)) return "";
  return `${total} ${total === 1 ? "ferramenta" : "ferramentas"}`;
}

export function rotulosSessao(sessao) {
  const titulo = typeof sessao?.titulo === "string" ? sessao.titulo.trim() : "";
  const nome = typeof sessao?.nome === "string" ? sessao.nome.trim() : "";
  if (titulo) {
    return { principal: titulo, secundario: nome };
  }
  return { principal: nome || String(sessao?.id ?? ""), secundario: "" };
}
