import { ordenarAgentes } from "./formato.js";

export const LARGURA_SESSAO = 320;
export const ALTURA_SESSAO = 86;
export const LARGURA_AGENTE = 220;
export const ALTURA_AGENTE = 126;
const ESPACO_HORIZONTAL = 28;
const ESPACO_VERTICAL = 56;
const ALTURA_RAMO = 28;
const LARGURA_PADRAO = 1000;

export function calcularColunas(larguraDaJanela) {
  const largura = typeof larguraDaJanela === "number" && Number.isFinite(larguraDaJanela) && larguraDaJanela > 0
    ? larguraDaJanela
    : LARGURA_PADRAO;
  return Math.max(
    1,
    Math.min(6, Math.floor((largura + ESPACO_HORIZONTAL) / (LARGURA_AGENTE + ESPACO_HORIZONTAL))),
  );
}

export function calcularLayoutArvore(sessao, larguraDaJanela) {
  const agentes = ordenarAgentes(sessao.agentes);
  const quantidade = agentes.length;
  const colunas = calcularColunas(larguraDaJanela);
  const colunasNaGrade = Math.min(quantidade, colunas);
  const larguraGrade = colunasNaGrade > 0
    ? colunasNaGrade * LARGURA_AGENTE + (colunasNaGrade - 1) * ESPACO_HORIZONTAL
    : 0;
  const larguraTotal = Math.max(LARGURA_SESSAO, larguraGrade);

  const sessaoX = (larguraTotal - LARGURA_SESSAO) / 2;
  const sessaoY = 0;
  const origemX = sessaoX + LARGURA_SESSAO / 2;
  const origemY = sessaoY + ALTURA_SESSAO;
  const inicioGradeX = (larguraTotal - larguraGrade) / 2;

  const nos = [];
  const estrutura = [];
  const arestas = [];
  const totalFileiras = quantidade > 0 ? Math.ceil(quantidade / colunas) : 0;

  let topoTronco = origemY;

  for (let fileira = 0; fileira < totalFileiras; fileira++) {
    const inicio = fileira * colunas;
    const fim = Math.min(quantidade, inicio + colunas);
    const y = ALTURA_SESSAO + ESPACO_VERTICAL + fileira * (ALTURA_AGENTE + ESPACO_VERTICAL);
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
      const x = inicioGradeX + coluna * (LARGURA_AGENTE + ESPACO_HORIZONTAL);
      const destinoX = x + LARGURA_AGENTE / 2;

      if (destinoX < menorX) menorX = destinoX;
      if (destinoX > maiorX) maiorX = destinoX;
      if (x <= origemX && origemX <= x + LARGURA_AGENTE) {
        cobreTronco = true;
      }

      nos.push({ agente, x, y, largura: LARGURA_AGENTE, altura: ALTURA_AGENTE });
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

    topoTronco = cobreTronco ? y + ALTURA_AGENTE : trilhoY;
  }

  const alturaTotal = totalFileiras > 0
    ? ALTURA_SESSAO + totalFileiras * (ALTURA_AGENTE + ESPACO_VERTICAL)
    : ALTURA_SESSAO;

  return {
    caixa: { largura: larguraTotal, altura: alturaTotal },
    colunas,
    sessao: {
      dados: sessao,
      x: sessaoX,
      y: sessaoY,
      largura: LARGURA_SESSAO,
      altura: ALTURA_SESSAO,
    },
    nos,
    estrutura,
    arestas,
  };
}
