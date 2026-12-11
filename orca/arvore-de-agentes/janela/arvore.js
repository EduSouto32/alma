import { criarCamadaCurvas } from "./curvas.js";
import {
  ehEstadoConcluido,
  ehEstadoErro,
  formatarAcao,
  formatarDuracao,
  normalizarIa,
  rotuloEstado,
  rotulosSessao,
} from "./formato.js";

export function criarRenderizadorArvore({ camadaCurvas, camadaCartoes, aoSelecionarAgente }) {
  const curvas = criarCamadaCurvas(camadaCurvas);
  const mapaCartoes = new Map();
  let cartaoSessao = null;

  function garantirCartaoSessao() {
    if (cartaoSessao) return cartaoSessao;
    const raiz = document.createElement("div");
    raiz.className = "cartao-sessao";

    const topo = document.createElement("div");
    topo.className = "cartao-sessao-topo";

    const ponto = document.createElement("span");
    ponto.className = "ponto";
    ponto.setAttribute("aria-hidden", "true");

    const titulo = document.createElement("span");
    titulo.className = "cartao-sessao-titulo";

    topo.append(ponto, titulo);

    const projeto = document.createElement("div");
    projeto.className = "cartao-sessao-projeto";

    const meta = document.createElement("div");
    meta.className = "cartao-sessao-meta";

    raiz.append(topo, projeto, meta);
    camadaCartoes.append(raiz);
    cartaoSessao = { raiz, ponto, titulo, projeto, meta };
    return cartaoSessao;
  }

  function atualizarCartaoSessao(blocoSessao) {
    const registro = garantirCartaoSessao();
    const { dados, x, y } = blocoSessao;
    const trabalhando = dados.estado === "trabalhando";
    const agentes = Array.isArray(dados.agentes) ? dados.agentes : [];
    const rodando = agentes.filter((a) => a.estado === "rodando").length;
    const { principal, secundario } = rotulosSessao(dados);

    registro.raiz.style.left = `${x}px`;
    registro.raiz.style.top = `${y}px`;
    registro.raiz.title = secundario ? `${principal} · ${secundario}` : principal;
    registro.ponto.classList.toggle("ponto-trabalhando", trabalhando);
    registro.titulo.textContent = principal;
    registro.projeto.hidden = secundario === "";
    registro.projeto.textContent = secundario;

    const totalTexto = `${agentes.length} ${agentes.length === 1 ? "agente" : "agentes"}`;
    const partes = [trabalhando ? "trabalhando" : "parada"];
    if (rodando > 0) partes.push(`${rodando} rodando`);
    partes.push(totalTexto);
    registro.meta.textContent = partes.join(" · ");
  }

  function criarCartaoAgente(agenteId) {
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "cartao-agente";
    botao.dataset.agenteId = agenteId;

    const cabecalho = document.createElement("div");
    cabecalho.className = "agente-cabecalho";

    const ponto = document.createElement("span");
    ponto.setAttribute("aria-hidden", "true");

    const tipo = document.createElement("span");
    tipo.className = "agente-tipo";

    const tempo = document.createElement("span");
    tempo.className = "agente-tempo";

    cabecalho.append(ponto, tipo, tempo);

    const descricao = document.createElement("p");
    descricao.className = "agente-descricao";

    const acoes = document.createElement("ul");
    acoes.className = "agente-acoes";

    botao.append(cabecalho, descricao, acoes);
    botao.addEventListener("click", () => aoSelecionarAgente(agenteId, botao));

    return { botao, ponto, tipo, tempo, descricao, acoes };
  }

  function atualizarCartaoAgente(registro, no, selecionado, agoraMs) {
    const { agente, x, y } = no;
    const ia = normalizarIa(agente.ia);
    const rodando = agente.estado === "rodando";

    registro.botao.style.left = `${x}px`;
    registro.botao.style.top = `${y}px`;
    registro.botao.classList.toggle("estado-erro", ehEstadoErro(agente.estado));
    registro.botao.classList.toggle("estado-concluido", ehEstadoConcluido(agente.estado));
    registro.botao.classList.toggle("selecionado", selecionado);
    registro.botao.setAttribute("aria-pressed", String(selecionado));
    registro.botao.setAttribute("aria-label", `${agente.tipo || "Agente"}, ${rotuloEstado(agente.estado)}, ${agente.descricao || "sem descrição"}`);

    registro.ponto.className = `ponto ponto-${ia}`;
    registro.tipo.textContent = agente.tipo || "Agente";
    registro.tempo.textContent = formatarDuracao(agente.inicio, rodando ? null : agente.fim, agoraMs);
    registro.descricao.textContent = agente.descricao || "Sem descrição";

    const ultimas = Array.isArray(agente.acoes) ? agente.acoes.slice(-3) : [];
    const itens = [];
    for (const acao of ultimas) {
      const texto = formatarAcao(acao);
      if (!texto) continue;
      const li = document.createElement("li");
      li.className = "agente-acao";
      li.textContent = texto;
      itens.push(li);
    }
    registro.acoes.replaceChildren(...itens);
  }

  return {
    renderizar(layout, agenteSelecionadoId, agoraMs) {
      curvas.renderizar(layout);
      atualizarCartaoSessao(layout.sessao);

      const idsAtuais = new Set(layout.nos.map((n) => n.agente.id));
      for (const [id, registro] of mapaCartoes.entries()) {
        if (!idsAtuais.has(id)) {
          registro.botao.remove();
          mapaCartoes.delete(id);
        }
      }

      let cursor = cartaoSessao.raiz.nextElementSibling;
      for (const no of layout.nos) {
        let registro = mapaCartoes.get(no.agente.id);
        if (!registro) {
          registro = criarCartaoAgente(no.agente.id);
          mapaCartoes.set(no.agente.id, registro);
        }
        atualizarCartaoAgente(registro, no, no.agente.id === agenteSelecionadoId, agoraMs);

        if (registro.botao !== cursor) {
          camadaCartoes.insertBefore(registro.botao, cursor);
        } else {
          cursor = cursor.nextElementSibling;
        }
      }
    },
    atualizarTempos(agentes, agoraMs) {
      for (const agente of agentes) {
        if (agente.estado !== "rodando") continue;
        const registro = mapaCartoes.get(agente.id);
        if (registro) {
          registro.tempo.textContent = formatarDuracao(agente.inicio, null, agoraMs);
        }
      }
    },
    limpar() {
      curvas.limpar();
      mapaCartoes.clear();
      cartaoSessao = null;
      camadaCartoes.replaceChildren();
    },
  };
}
