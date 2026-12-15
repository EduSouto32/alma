import { isCompletedState, normalizeAi } from "./format.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function syncPaths(group, map, items, onUpdate) {
  const currentIds = new Set(items.map((item) => item.id));
  for (const [id, path] of map.entries()) {
    if (!currentIds.has(id)) {
      path.remove();
      map.delete(id);
    }
  }

  for (const item of items) {
    let path = map.get(item.id);
    if (!path) {
      path = document.createElementNS(SVG_NS, "path");
      group.append(path);
      map.set(item.id, path);
    }
    onUpdate(path, item);
  }
}

export function createCurveLayer(svg) {
  const structureMap = new Map();
  const curveMap = new Map();
  let structureGroup = null;
  let edgeGroup = null;

  function ensureGroups() {
    if (structureGroup && structureGroup.isConnected && edgeGroup && edgeGroup.isConnected) {
      return;
    }
    structureGroup = document.createElementNS(SVG_NS, "g");
    structureGroup.setAttribute("class", "camada-estrutura");
    edgeGroup = document.createElementNS(SVG_NS, "g");
    edgeGroup.setAttribute("class", "camada-arestas");
    svg.replaceChildren(structureGroup, edgeGroup);
  }

  return {
    renderizar(layout) {
      const { largura, altura } = layout.caixa;
      svg.setAttribute("width", String(largura));
      svg.setAttribute("height", String(altura));
      svg.setAttribute("viewBox", `0 0 ${largura} ${altura}`);

      ensureGroups();

      const structure = Array.isArray(layout.estrutura) ? layout.estrutura : [];
      syncPaths(structureGroup, structureMap, structure, (path, segment) => {
        path.setAttribute("d", segment.caminho);
        path.setAttribute("class", "linha-estrutura");
      });

      syncPaths(edgeGroup, curveMap, layout.arestas, (curve, edge) => {
        const ai = normalizeAi(edge.ia);
        const classes = ["curva-agente", `curva-${ai}`];
        if (edge.estado === "rodando") classes.push("curva-rodando");
        else if (isCompletedState(edge.estado)) classes.push("curva-concluida");

        curve.setAttribute("d", edge.caminho);
        curve.setAttribute("class", classes.join(" "));
      });
    },
    limpar() {
      structureMap.clear();
      curveMap.clear();
      structureGroup = null;
      edgeGroup = null;
      svg.replaceChildren();
    },
  };
}
