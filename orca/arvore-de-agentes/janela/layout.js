import { ordenarAgentes } from "./formato.js";

export const LARGURA_SESSAO = 280;
export const ALTURA_SESSAO = 74;
export const LARGURA_AGENTE = 220;
export const ALTURA_AGENTE = 126;
const ESPACO_HORIZONTAL = 28;
const ESPACO_VERTICAL = 88;

export function calcularLayoutArvore(sessao) {
  const agentes = ordenarAgentes(sessao.agentes);
  const quantidade = agentes.length;
  const larguraAgentes = quantidade > 0
    ? quantidade * LARGURA_AGENTE + (quantidade - 1) * ESPACO_HORIZONTAL
    : 0;
  const larguraTotal = Math.max(LARGURA_SESSAO, larguraAgentes);

  const sessaoX = (larguraTotal - LARGURA_SESSAO) / 2;
  const sessaoY = 0;
  const origemX = sessaoX + LARGURA_SESSAO / 2;
  const origemY = sessaoY + ALTURA_SESSAO;

  const inicioAgentesX = (larguraTotal - larguraAgentes) / 2;
  const agenteY = ALTURA_SESSAO + ESPACO_VERTICAL;
  const meioY = origemY + (agenteY - origemY) / 2;

  const nos = [];
  const arestas = [];

  for (let i = 0; i < quantidade; i++) {
    const agente = agentes[i];
    const x = inicioAgentesX + i * (LARGURA_AGENTE + ESPACO_HORIZONTAL);
    const y = agenteY;
    const destinoX = x + LARGURA_AGENTE / 2;
    const destinoY = y;

    nos.push({ agente, x, y, largura: LARGURA_AGENTE, altura: ALTURA_AGENTE });
    arestas.push({
      id: agente.id,
      ia: agente.ia,
      estado: agente.estado,
      caminho: `M ${origemX} ${origemY} C ${origemX} ${meioY}, ${destinoX} ${meioY}, ${destinoX} ${destinoY}`,
    });
  }

  const alturaTotal = quantidade > 0 ? agenteY + ALTURA_AGENTE : ALTURA_SESSAO;

  return {
    caixa: { largura: larguraTotal, altura: alturaTotal },
    sessao: {
      dados: sessao,
      x: sessaoX,
      y: sessaoY,
      largura: LARGURA_SESSAO,
      altura: ALTURA_SESSAO,
    },
    nos,
    arestas,
  };
}
