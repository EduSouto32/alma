import { ehEstadoConcluido, normalizarIa } from "./formato.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function sincronizarCaminhos(grupo, mapa, itens, aoAtualizar) {
  const idsAtuais = new Set(itens.map((item) => item.id));
  for (const [id, caminho] of mapa.entries()) {
    if (!idsAtuais.has(id)) {
      caminho.remove();
      mapa.delete(id);
    }
  }

  for (const item of itens) {
    let caminho = mapa.get(item.id);
    if (!caminho) {
      caminho = document.createElementNS(SVG_NS, "path");
      grupo.append(caminho);
      mapa.set(item.id, caminho);
    }
    aoAtualizar(caminho, item);
  }
}

export function criarCamadaCurvas(svg) {
  const mapaEstrutura = new Map();
  const mapaCurvas = new Map();
  let grupoEstrutura = null;
  let grupoArestas = null;

  function garantirGrupos() {
    if (grupoEstrutura && grupoEstrutura.isConnected && grupoArestas && grupoArestas.isConnected) {
      return;
    }
    grupoEstrutura = document.createElementNS(SVG_NS, "g");
    grupoEstrutura.setAttribute("class", "camada-estrutura");
    grupoArestas = document.createElementNS(SVG_NS, "g");
    grupoArestas.setAttribute("class", "camada-arestas");
    svg.replaceChildren(grupoEstrutura, grupoArestas);
  }

  return {
    renderizar(layout) {
      const { largura, altura } = layout.caixa;
      svg.setAttribute("width", String(largura));
      svg.setAttribute("height", String(altura));
      svg.setAttribute("viewBox", `0 0 ${largura} ${altura}`);

      garantirGrupos();

      const estrutura = Array.isArray(layout.estrutura) ? layout.estrutura : [];
      sincronizarCaminhos(grupoEstrutura, mapaEstrutura, estrutura, (caminho, trecho) => {
        caminho.setAttribute("d", trecho.caminho);
        caminho.setAttribute("class", "linha-estrutura");
      });

      sincronizarCaminhos(grupoArestas, mapaCurvas, layout.arestas, (curva, aresta) => {
        const ia = normalizarIa(aresta.ia);
        const classes = ["curva-agente", `curva-${ia}`];
        if (aresta.estado === "rodando") classes.push("curva-rodando");
        else if (ehEstadoConcluido(aresta.estado)) classes.push("curva-concluida");

        curva.setAttribute("d", aresta.caminho);
        curva.setAttribute("class", classes.join(" "));
      });
    },
    limpar() {
      mapaEstrutura.clear();
      mapaCurvas.clear();
      grupoEstrutura = null;
      grupoArestas = null;
      svg.replaceChildren();
    },
  };
}
