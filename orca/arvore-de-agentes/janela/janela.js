import { criarRenderizadorArvore } from "./arvore.js";
import { criarCamera } from "./camera.js";
import { criarFaixaChips } from "./chips.js";
import { criarFonteDeDados } from "./dados.js";
import { escolherSessaoInicial } from "./formato.js";
import { criarGaveta } from "./gaveta.js";
import { calcularLayoutArvore } from "./layout.js";

const areaPrincipal = document.querySelector(".area-principal");
const quadro = document.getElementById("quadro");
const palco = document.getElementById("palco");
const camadaCurvas = document.getElementById("camada-curvas");
const camadaCartoes = document.getElementById("camada-cartoes");
const faixaChipsEl = document.getElementById("faixa-chips");
const gavetaEl = document.getElementById("gaveta");
const estadoTela = document.getElementById("estado-tela");
const estadoMensagem = document.getElementById("estado-mensagem");
const botaoTentarEstado = document.getElementById("botao-tentar-estado");
const avisoErro = document.getElementById("aviso-erro");
const avisoErroTexto = document.getElementById("aviso-erro-texto");
const botaoTentarAviso = document.getElementById("botao-tentar-aviso");
const botaoAjustar = document.getElementById("botao-ajustar");

let sessoes = [];
let sessaoAtivaId = null;
let agenteSelecionadoId = null;
let layoutAtual = null;
let carregouAlgumaVez = false;

function obterSessaoAtiva() {
  return sessoes.find((s) => s.id === sessaoAtivaId) ?? null;
}

function obterAgenteSelecionado() {
  const sessao = obterSessaoAtiva();
  if (!sessao || !Array.isArray(sessao.agentes)) return null;
  return sessao.agentes.find((a) => a.id === agenteSelecionadoId) ?? null;
}

function mostrarEstadoTela(tipo, mensagem = "") {
  const ativo = tipo !== null;
  estadoTela.hidden = !ativo;
  estadoTela.classList.toggle("erro", tipo === "erro");
  estadoMensagem.textContent = mensagem;
  botaoTentarEstado.hidden = tipo !== "erro";
  palco.hidden = ativo;
  botaoAjustar.disabled = ativo;
}

function mostrarAvisoErro(mensagem) {
  const ativo = Boolean(mensagem);
  avisoErro.hidden = !ativo;
  avisoErroTexto.textContent = mensagem || "";
}

const camera = criarCamera({
  quadro,
  palco,
  aoRedimensionar() {
    if (obterSessaoAtiva()) {
      renderizarAtual({ deveAjustar: true });
    }
  },
});

const gaveta = criarGaveta(gavetaEl, {
  aoFechar() {
    areaPrincipal.classList.remove("gaveta-aberta");
    if (agenteSelecionadoId !== null) {
      agenteSelecionadoId = null;
      if (layoutAtual) {
        arvore.renderizar(layoutAtual, null, Date.now());
      }
    }
  },
});

const faixaChips = criarFaixaChips(faixaChipsEl, (id) => {
  if (id === sessaoAtivaId) {
    ajustarCamera();
    return;
  }
  sessaoAtivaId = id;
  agenteSelecionadoId = null;
  gaveta.fechar();
  renderizarAtual({ deveAjustar: true });
});

const arvore = criarRenderizadorArvore({
  camadaCurvas,
  camadaCartoes,
  aoSelecionarAgente(agenteId, botaoOrigem) {
    agenteSelecionadoId = agenteId;
    const agente = obterAgenteSelecionado();
    if (!agente) return;
    const agoraMs = Date.now();
    gaveta.abrir(agente, agoraMs, botaoOrigem);
    areaPrincipal.classList.add("gaveta-aberta");
    if (layoutAtual) {
      arvore.renderizar(layoutAtual, agenteSelecionadoId, agoraMs);
    }
  },
});

function ajustarCamera() {
  if (!layoutAtual) return;
  const deslocamento = window.innerWidth > 640 ? gaveta.obterLarguraVisivel() : 0;
  camera.ajustar(layoutAtual.caixa, deslocamento);
}

function renderizarAtual({ deveAjustar = false } = {}) {
  const agoraMs = Date.now();
  faixaChips.renderizar(sessoes, sessaoAtivaId);

  const sessao = obterSessaoAtiva();
  if (!sessao) {
    layoutAtual = null;
    arvore.limpar();
    gaveta.fechar();
    mostrarEstadoTela("vazio", "Nenhuma sessão com agentes nas últimas 6 horas");
    return;
  }

  mostrarEstadoTela(null);
  layoutAtual = calcularLayoutArvore(sessao, camera.obterLarguraUtil());
  arvore.renderizar(layoutAtual, agenteSelecionadoId, agoraMs);

  if (agenteSelecionadoId !== null) {
    const agente = obterAgenteSelecionado();
    if (agente) {
      gaveta.atualizar(agente, agoraMs);
    } else {
      agenteSelecionadoId = null;
      gaveta.fechar();
    }
  }

  if (deveAjustar) {
    requestAnimationFrame(() => ajustarCamera());
  }
}

const fonteDeDados = criarFonteDeDados({
  intervaloMs: 2000,
  aoReceber(dados) {
    carregouAlgumaVez = true;
    mostrarAvisoErro(null);
    sessoes = dados.sessoes;

    const anteriorId = sessaoAtivaId;
    if (!sessaoAtivaId || !sessoes.some((s) => s.id === sessaoAtivaId)) {
      sessaoAtivaId = escolherSessaoInicial(sessoes);
    }

    const mudouSessao = sessaoAtivaId !== anteriorId;
    if (mudouSessao) {
      agenteSelecionadoId = null;
      gaveta.fechar();
    }

    renderizarAtual({ deveAjustar: mudouSessao });
  },
  aoErro(mensagem) {
    if (!carregouAlgumaVez) {
      faixaChips.limpar();
      arvore.limpar();
      gaveta.fechar();
      layoutAtual = null;
      mostrarEstadoTela("erro", mensagem);
      return;
    }
    mostrarAvisoErro(mensagem);
  },
});

function tentarDeNovo() {
  if (!carregouAlgumaVez) {
    mostrarEstadoTela("carregando", "Carregando sessões...");
  } else {
    mostrarAvisoErro(null);
  }
  fonteDeDados.tentarDeNovo();
}

botaoAjustar.addEventListener("click", ajustarCamera);
botaoTentarEstado.addEventListener("click", tentarDeNovo);
botaoTentarAviso.addEventListener("click", tentarDeNovo);

setInterval(() => {
  const sessao = obterSessaoAtiva();
  if (!sessao || !Array.isArray(sessao.agentes)) return;
  const agoraMs = Date.now();
  arvore.atualizarTempos(sessao.agentes, agoraMs);
  const agente = obterAgenteSelecionado();
  if (agente) {
    gaveta.atualizarTempo(agente, agoraMs);
  }
}, 1000);

mostrarEstadoTela("carregando", "Carregando sessões...");
fonteDeDados.iniciar();
