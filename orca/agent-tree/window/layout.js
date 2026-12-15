import { sortAgents } from "./format.js";

export const SESSION_WIDTH = 320;
export const SESSION_HEIGHT = 86;
export const AGENT_WIDTH = 220;
export const AGENT_HEIGHT = 126;
const ESPACO_HORIZONTAL = 28;
const ESPACO_VERTICAL = 56;
const ALTURA_RAMO = 28;
const LARGURA_PADRAO = 1000;

export function calculateColumns(larguraDaJanela) {
  const largura = typeof larguraDaJanela === "number" && Number.isFinite(larguraDaJanela) && larguraDaJanela > 0
    ? larguraDaJanela
    : LARGURA_PADRAO;
  return Math.max(
    1,
    Math.min(6, Math.floor((largura + ESPACO_HORIZONTAL) / (AGENT_WIDTH + ESPACO_HORIZONTAL))),
  );
}

export function calculateTreeLayout(sessao, larguraDaJanela) {
  const agentes = sortAgents(sessao.agentes);
  const quantidade = agentes.length;
  const colunas = calculateColumns(larguraDaJanela);
  const colunasNaGrade = Math.min(quantidade, colunas);
  const larguraGrade = colunasNaGrade > 0
    ? colunasNaGrade * AGENT_WIDTH + (colunasNaGrade - 1) * ESPACO_HORIZONTAL
    : 0;
  const larguraTotal = Math.max(SESSION_WIDTH, larguraGrade);

  const sessaoX = (larguraTotal - SESSION_WIDTH) / 2;
  const sessaoY = 0;
  const origemX = sessaoX + SESSION_WIDTH / 2;
  const origemY = sessaoY + SESSION_HEIGHT;
  const inicioGradeX = (larguraTotal - larguraGrade) / 2;

  const nos = [];
  const estrutura = [];
  const arestas = [];
  const totalFileiras = quantidade > 0 ? Math.ceil(quantidade / colunas) : 0;

  let topoTronco = origemY;

  for (let fileira = 0; fileira < totalFileiras; fileira++) {
    const inicio = fileira * colunas;
    const fim = Math.min(quantidade, inicio + colunas);
    const y = SESSION_HEIGHT + ESPACO_VERTICAL + fileira * (AGENT_HEIGHT + ESPACO_VERTICAL);
    const trilhoY = y - ALTURA_RAMO;

    estrutura.push({
      id: `tronco-${fileira}`,
      caminho: `M ${origemX} ${topoTronco} L ${origemX} ${trilhoY}`,
    });

    let menorX = origemX;
    let maiorX = origemX;
    let cobreTronco = false;

    for (let i = inicio; i < fim; i++) {
      const coluna = i - inicio;
      const agente = agentes[i];
      const x = inicioGradeX + coluna * (AGENT_WIDTH + ESPACO_HORIZONTAL);
      const destinoX = x + AGENT_WIDTH / 2;

      if (destinoX < menorX) menorX = destinoX;
      if (destinoX > maiorX) maiorX = destinoX;
      if (x <= origemX && origemX <= x + AGENT_WIDTH) {
        cobreTronco = true;
      }

      nos.push({ agente, x, y, largura: AGENT_WIDTH, altura: AGENT_HEIGHT });
      arestas.push({
        id: agente.id,
        ia: agente.ia,
        estado: agente.estado,
        caminho: `M ${destinoX} ${trilhoY} L ${destinoX} ${y}`,
      });
    }

    if (maiorX > menorX) {
      estrutura.push({
        id: `trilho-${fileira}`,
        caminho: `M ${menorX} ${trilhoY} L ${maiorX} ${trilhoY}`,
      });
    }

    topoTronco = cobreTronco ? y + AGENT_HEIGHT : trilhoY;
  }

  const alturaTotal = totalFileiras > 0
    ? SESSION_HEIGHT + totalFileiras * (AGENT_HEIGHT + ESPACO_VERTICAL)
    : SESSION_HEIGHT;

  return {
    caixa: { largura: larguraTotal, altura: alturaTotal },
    colunas,
    sessao: {
      dados: sessao,
      x: sessaoX,
      y: sessaoY,
      largura: SESSION_WIDTH,
      altura: SESSION_HEIGHT,
    },
    nos,
    estrutura,
    arestas,
  };
}
