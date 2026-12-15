/**
 * Desenho do nó de um agente (linha e painel de detalhe) na árvore.
 */

import { duracao, rotuloDoEstado } from "./desenhoDaArvore.js";
import {
  chaveDoAgente,
  normalizarEstadoDoAgente,
  normalizarIa,
  paraMilissegundos,
  tempoDoAgenteMs,
  textoSeguro,
} from "./normalizarDados.js";
import {
  rotuloAcessivelDoAgente,
  textoDeMetadadosDoAgente,
} from "./textosDoPainel.js";

function criarSpan(classe, texto) {
  const elemento = document.createElement("span");
  elemento.className = classe;
  if (texto !== undefined) {
    elemento.textContent = texto;
  }
  return elemento;
}

/** Cria um bloco de texto monoespaçado com rolagem própria para tarefa ou retorno. */
function criarSecaoDeDetalhe(rotulo, conteudo, textoVazio, tipoBloco) {
  const secao = document.createElement("div");
  secao.className = "agente-secao";

  const titulo = document.createElement("p");
  titulo.className = "agente-secao-rotulo";
  titulo.textContent = rotulo;

  const texto = textoSeguro(conteudo).trim();
  const pre = document.createElement("pre");
  pre.className =
    texto.length > 0
      ? "agente-bloco-mono"
      : "agente-bloco-mono agente-bloco-mono--vazio";
  pre.dataset.rolagemBloco = tipoBloco;
  pre.tabIndex = 0;
  pre.setAttribute("aria-label", rotulo);
  pre.textContent = texto.length > 0 ? texto : textoVazio;

  secao.append(titulo, pre);
  return secao;
}

/** Cria o painel expansível com metadados, tarefa e retorno de um agente. */
function criarDetalheDoAgente(agente, detalheId, chave, estadoNormalizado) {
  const detalhe = document.createElement("div");
  detalhe.id = detalheId;
  detalhe.className = "agente-detalhe";

  const metadados = textoDeMetadadosDoAgente(agente);
  if (metadados.length > 0) {
    const info = document.createElement("p");
    info.className = "agente-detalhe-info";
    info.textContent = metadados;
    detalhe.append(info);
  }

  const textoRetornoVazio =
    estadoNormalizado === "rodando"
      ? "Aguardando retorno..."
      : "Sem retorno registrado.";

  detalhe.append(
    criarSecaoDeDetalhe("Tarefa", agente?.tarefa, "Sem tarefa registrada.", `tarefa:${chave}`),
    criarSecaoDeDetalhe("Retorno", agente?.retorno, textoRetornoVazio, `retorno:${chave}`)
  );

  return detalhe;
}

/**
 * Cria o elemento de lista de um agente na árvore.
 *
 * @param {{
 *   sessaoId: string,
 *   agente: object,
 *   agoraMs: number,
 *   geradoEm: number|string|null,
 *   selecionado: boolean,
 *   animarEntrada: boolean,
 *   aoAlternarSelecao: (chave: string) => void,
 * }} opcoes
 * @returns {HTMLLIElement}
 */
export function criarNoDeAgente({
  sessaoId,
  agente,
  agoraMs,
  geradoEm,
  selecionado,
  animarEntrada,
  aoAlternarSelecao,
}) {
  const agenteId = textoSeguro(agente?.id);
  const chave = chaveDoAgente(sessaoId, agenteId);
  const iaNormalizada = normalizarIa(agente?.ia);
  const estadoNormalizado = normalizarEstadoDoAgente(agente?.estado);
  const detalheId = `detalhe-${encodeURIComponent(chave)}`;

  const item = document.createElement("li");
  item.className = "agente-no";
  item.dataset.ia = iaNormalizada;
  item.dataset.estado = estadoNormalizado;

  if (selecionado) {
    item.classList.add("agente-no--selecionado");
  }

  if (animarEntrada) {
    item.classList.add("agente-no--nova");
  }

  const bloco = document.createElement("div");
  bloco.className = "agente-bloco";

  const tipoTexto = textoSeguro(agente?.tipo).trim() || "agente";
  const descricaoTexto = textoSeguro(agente?.descricao).trim();
  const rotuloEstado = rotuloDoEstado(estadoNormalizado);
  const tempoFormatado = duracao(tempoDoAgenteMs(agente, agoraMs, geradoEm));

  const botaoLinha = document.createElement("button");
  botaoLinha.type = "button";
  botaoLinha.className = "agente-linha";
  botaoLinha.dataset.focoId = `agente:${chave}`;
  botaoLinha.setAttribute("aria-expanded", selecionado ? "true" : "false");
  if (selecionado) {
    botaoLinha.setAttribute("aria-controls", detalheId);
  }
  botaoLinha.setAttribute(
    "aria-label",
    rotuloAcessivelDoAgente({
      tipoTexto,
      iaNormalizada,
      descricaoTexto,
      rotuloEstado,
      tempoFormatado,
    })
  );

  const ponto = criarSpan("agente-ponto");
  ponto.setAttribute("aria-hidden", "true");

  const tipo = criarSpan("agente-tipo", tipoTexto);

  const descricao = criarSpan("agente-descricao", descricaoTexto);
  if (descricaoTexto.length > 0) {
    descricao.title = descricaoTexto;
  }

  const meta = criarSpan("agente-meta");
  const spanEstado = criarSpan("agente-estado", rotuloEstado);
  const spanTempo = criarSpan("agente-tempo", tempoFormatado);

  const inicioMs = paraMilissegundos(agente?.inicio);
  if (estadoNormalizado === "rodando" && inicioMs !== null && agente?.fim == null) {
    spanTempo.dataset.tempoRodando = String(inicioMs);
  }

  meta.append(spanEstado, spanTempo);
  botaoLinha.append(ponto, tipo, descricao, meta);

  botaoLinha.addEventListener("click", () => {
    aoAlternarSelecao(chave);
  });

  bloco.append(botaoLinha);

  if (selecionado) {
    bloco.append(
      criarDetalheDoAgente(agente, detalheId, chave, estadoNormalizado)
    );
  }

  item.append(bloco);
  return item;
}
