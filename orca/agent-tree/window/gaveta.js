import {
  ehEstadoErro,
  formatarDuracao,
  normalizarIa,
  resumoFerramentas,
  rotuloEstado,
} from "./formato.js";

function criarSecao(rotuloTexto, conteudoEl) {
  const secao = document.createElement("section");
  secao.className = "gaveta-secao";

  const rotulo = document.createElement("h3");
  rotulo.className = "gaveta-rotulo";
  rotulo.textContent = rotuloTexto;

  secao.append(rotulo, conteudoEl);
  return secao;
}

function atualizarBlocoPre(elemento, valor, textoVazio) {
  const temConteudo = typeof valor === "string" && valor.trim() !== "";
  const texto = temConteudo ? valor : textoVazio;
  elemento.classList.toggle("gaveta-vazio", !temConteudo);
  if (elemento.textContent !== texto) {
    elemento.textContent = texto;
  }
}

export function criarGaveta(elemento, { aoFechar }) {
  let origemFoco = null;

  const topo = document.createElement("div");
  topo.className = "gaveta-topo";

  const tituloBloco = document.createElement("div");
  tituloBloco.className = "gaveta-titulo-bloco";

  const ponto = document.createElement("span");
  ponto.setAttribute("aria-hidden", "true");

  const titulo = document.createElement("h2");
  titulo.className = "gaveta-titulo";

  tituloBloco.append(ponto, titulo);

  const botaoFechar = document.createElement("button");
  botaoFechar.type = "button";
  botaoFechar.className = "gaveta-fechar";
  botaoFechar.setAttribute("aria-label", "Fechar detalhes");
  botaoFechar.textContent = "×";

  topo.append(tituloBloco, botaoFechar);

  const meta = document.createElement("div");
  meta.className = "gaveta-meta";
  const elEstado = document.createElement("span");
  const elModelo = document.createElement("span");
  const elDuracao = document.createElement("span");
  const elFerramentas = document.createElement("span");
  meta.append(elEstado, elModelo, elDuracao, elFerramentas);

  const corpo = document.createElement("div");
  corpo.className = "gaveta-corpo";

  const elDescricao = document.createElement("p");
  elDescricao.className = "gaveta-descricao";

  const elTarefa = document.createElement("pre");
  elTarefa.className = "gaveta-pre";

  const elRetorno = document.createElement("pre");
  elRetorno.className = "gaveta-pre";

  corpo.append(
    criarSecao("Descrição", elDescricao),
    criarSecao("Tarefa", elTarefa),
    criarSecao("Retorno", elRetorno),
  );

  elemento.replaceChildren(topo, meta, corpo);

  function preencher(agente, agoraMs) {
    const ia = normalizarIa(agente.ia);
    const rodando = agente.estado === "rodando";

    ponto.className = `ponto ponto-${ia}`;
    titulo.textContent = agente.tipo || "Agente";

    elEstado.textContent = rotuloEstado(agente.estado);
    elEstado.className = ehEstadoErro(agente.estado) ? "gaveta-estado-erro" : "";

    const modeloTexto = agente.modelo ? `${ia} · ${agente.modelo}` : ia;
    elModelo.textContent = modeloTexto;

    elDuracao.textContent = formatarDuracao(agente.inicio, rodando ? null : agente.fim, agoraMs);

    const resumo = resumoFerramentas(agente.ferramentas);
    elFerramentas.textContent = resumo;
    elFerramentas.hidden = resumo === "";

    elDescricao.textContent = agente.descricao || "Sem descrição.";
    atualizarBlocoPre(elTarefa, agente.tarefa, "Sem tarefa registrada.");
    atualizarBlocoPre(
      elRetorno,
      agente.retorno,
      rodando ? "Em execução..." : "Sem retorno registrado.",
    );
  }

  function fechar({ devolverFoco = false } = {}) {
    if (elemento.hidden) return;
    elemento.hidden = true;
    const alvo = origemFoco;
    origemFoco = null;
    aoFechar();
    if (devolverFoco && alvo && alvo.isConnected) {
      alvo.focus();
    }
  }

  botaoFechar.addEventListener("click", () => fechar({ devolverFoco: true }));

  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && !elemento.hidden) {
      evento.preventDefault();
      fechar({ devolverFoco: true });
    }
  });

  return {
    abrir(agente, agoraMs, origem = null) {
      origemFoco = origem;
      preencher(agente, agoraMs);
      elemento.hidden = false;
    },
    atualizar(agente, agoraMs) {
      if (elemento.hidden) return;
      preencher(agente, agoraMs);
    },
    atualizarTempo(agente, agoraMs) {
      if (elemento.hidden || agente.estado !== "rodando") return;
      elDuracao.textContent = formatarDuracao(agente.inicio, null, agoraMs);
    },
    fechar,
    obterLarguraVisivel() {
      return elemento.hidden ? 0 : elemento.getBoundingClientRect().width;
    },
  };
}
