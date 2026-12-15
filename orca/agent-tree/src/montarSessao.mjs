// Monta o modelo de leitura de uma sessão com nome, estado de atividade e agentes ordenados. Função pura.
import { nomeDaSessao } from "./nomeDaSessao.mjs";

const JANELA_TRABALHANDO_MS = 120_000;

function compararInicio(a, b) {
  const inicioA = typeof a?.inicio === "number" ? a.inicio : Infinity;
  const inicioB = typeof b?.inicio === "number" ? b.inicio : Infinity;
  if (inicioA === inicioB) return 0;
  return inicioA - inicioB;
}

/**
 * Monta o resumo de uma sessão do Claude com seus subagentes ordenados por início.
 *
 * @param {{
 *   id: string,
 *   cwd: string | null | undefined,
 *   ultimaAtividade: number,
 *   agentes?: Array<{ inicio: number | null }>,
 *   agora: number,
 * }} entrada
 */
export function montarSessao({ id, cwd, titulo = "", ultimaAtividade, agentes = [], agora }) {
  const agentesOrdenados = Array.isArray(agentes) ? [...agentes].sort(compararInicio) : [];
  const conversaRecente =
    typeof ultimaAtividade === "number" &&
    typeof agora === "number" &&
    agora - ultimaAtividade < JANELA_TRABALHANDO_MS;
  // Um agente em segundo plano roda enquanto a conversa principal fica parada.
  const trabalhando = conversaRecente || agentesOrdenados.some((agente) => agente?.estado === "rodando");

  return {
    id,
    nome: nomeDaSessao(cwd),
    titulo,
    cwd: cwd ?? null,
    estado: trabalhando ? "trabalhando" : "parada",
    ultimaAtividade,
    agentes: agentesOrdenados,
  };
}
