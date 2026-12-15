import { sortAgents } from "./format.js";

export const SESSION_WIDTH = 320;
export const SESSION_HEIGHT = 86;
export const AGENT_WIDTH = 220;
export const AGENT_HEIGHT = 126;
const HORIZONTAL_GAP = 28;
const VERTICAL_GAP = 56;
const BRANCH_HEIGHT = 28;
const DEFAULT_WIDTH = 1000;

export function calculateColumns(windowWidth) {
  const width = typeof windowWidth === "number" && Number.isFinite(windowWidth) && windowWidth > 0
    ? windowWidth
    : DEFAULT_WIDTH;
  return Math.max(
    1,
    Math.min(6, Math.floor((width + HORIZONTAL_GAP) / (AGENT_WIDTH + HORIZONTAL_GAP))),
  );
}

export function calculateTreeLayout(session, windowWidth) {
  const agents = sortAgents(session.agentes);
  const count = agents.length;
  const columns = calculateColumns(windowWidth);
  const columnsInGrid = Math.min(count, columns);
  const gridWidth = columnsInGrid > 0
    ? columnsInGrid * AGENT_WIDTH + (columnsInGrid - 1) * HORIZONTAL_GAP
    : 0;
  const totalWidth = Math.max(SESSION_WIDTH, gridWidth);

  const sessionX = (totalWidth - SESSION_WIDTH) / 2;
  const sessionY = 0;
  const originX = sessionX + SESSION_WIDTH / 2;
  const originY = sessionY + SESSION_HEIGHT;
  const gridStartX = (totalWidth - gridWidth) / 2;

  const nos = [];
  const estrutura = [];
  const arestas = [];
  const totalRows = count > 0 ? Math.ceil(count / columns) : 0;

  let trunkTop = originY;

  for (let row = 0; row < totalRows; row++) {
    const start = row * columns;
    const end = Math.min(count, start + columns);
    const y = SESSION_HEIGHT + VERTICAL_GAP + row * (AGENT_HEIGHT + VERTICAL_GAP);
    const railY = y - BRANCH_HEIGHT;

    estrutura.push({
      id: `tronco-${row}`,
      caminho: `M ${originX} ${trunkTop} L ${originX} ${railY}`,
    });

    let minX = originX;
    let maxX = originX;
    let coversTrunk = false;

    for (let i = start; i < end; i++) {
      const column = i - start;
      const agente = agents[i];
      const x = gridStartX + column * (AGENT_WIDTH + HORIZONTAL_GAP);
      const targetX = x + AGENT_WIDTH / 2;

      if (targetX < minX) minX = targetX;
      if (targetX > maxX) maxX = targetX;
      if (x <= originX && originX <= x + AGENT_WIDTH) {
        coversTrunk = true;
      }

      nos.push({ agente, x, y, largura: AGENT_WIDTH, altura: AGENT_HEIGHT });
      arestas.push({
        id: agente.id,
        ia: agente.ia,
        estado: agente.estado,
        caminho: `M ${targetX} ${railY} L ${targetX} ${y}`,
      });
    }

    if (maxX > minX) {
      estrutura.push({
        id: `trilho-${row}`,
        caminho: `M ${minX} ${railY} L ${maxX} ${railY}`,
      });
    }

    trunkTop = coversTrunk ? y + AGENT_HEIGHT : railY;
  }

  const totalHeight = totalRows > 0
    ? SESSION_HEIGHT + totalRows * (AGENT_HEIGHT + VERTICAL_GAP)
    : SESSION_HEIGHT;

  return {
    caixa: { largura: totalWidth, altura: totalHeight },
    colunas: columns,
    sessao: {
      dados: session,
      x: sessionX,
      y: sessionY,
      largura: SESSION_WIDTH,
      altura: SESSION_HEIGHT,
    },
    nos,
    estrutura,
    arestas,
  };
}
