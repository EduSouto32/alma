import { ehEstadoConcluido, normalizarIa } from "./formato.js";

const SVG_NS = "http://www.w3.org/2000/svg";

export function criarCamadaCurvas(svg) {
  const mapaCurvas = new Map();

  return {
    renderizar(layout) {
      const { largura, altura } = layout.caixa;
      svg.setAttribute("width", String(largura));
      svg.setAttribute("height", String(altura));
      svg.setAttribute("viewBox", `0 0 ${largura} ${altura}`);

      const idsAtuais = new Set(layout.arestas.map((a) => a.id));
      for (const [id, curva] of mapaCurvas.entries()) {
        if (!idsAtuais.has(id)) {
          curva.remove();
          mapaCurvas.delete(id);
        }
      }

      for (const aresta of layout.arestas) {
        let curva = mapaCurvas.get(aresta.id);
        if (!curva) {
          curva = document.createElementNS(SVG_NS, "path");
          svg.append(curva);
          mapaCurvas.set(aresta.id, curva);
        }

        const ia = normalizarIa(aresta.ia);
        const classes = ["curva-agente", `curva-${ia}`];
        if (aresta.estado === "rodando") classes.push("curva-rodando");
        else if (ehEstadoConcluido(aresta.estado)) classes.push("curva-concluida");

        curva.setAttribute("d", aresta.caminho);
        curva.setAttribute("class", classes.join(" "));
      }
    },
    limpar() {
      mapaCurvas.clear();
      svg.replaceChildren();
    },
  };
}
