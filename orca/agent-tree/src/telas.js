/**
 * Controla os estados de tela do painel (carregando, vazio, erro e sucesso),
 * o resumo do cabeçalho e a preservação de foco e rolagem dos detalhes.
 */

import { mensagemDeErro, textoDeResumoGeral } from "./textosDoPainel.js";

/**
 * Captura posição de rolagem dos blocos de detalhe antes de re-renderizar.
 *
 * @param {ParentNode} listaSessoes
 * @returns {Map<string, number>}
 */
function capturarRolagensDeDetalhe(listaSessoes) {
  const rolagens = new Map();
  const blocos = listaSessoes.querySelectorAll("[data-rolagem-bloco]");

  for (const bloco of blocos) {
    rolagens.set(bloco.dataset.rolagemBloco, bloco.scrollTop);
  }

  return rolagens;
}

/**
 * Restaura posição de rolagem dos blocos de detalhe após re-renderizar.
 *
 * @param {ParentNode} listaSessoes
 * @param {Map<string, number>} rolagens
 */
function restaurarRolagensDeDetalhe(listaSessoes, rolagens) {
  if (rolagens.size === 0) {
    return;
  }

  const blocos = listaSessoes.querySelectorAll("[data-rolagem-bloco]");
  for (const bloco of blocos) {
    const topo = rolagens.get(bloco.dataset.rolagemBloco);
    if (typeof topo === "number" && topo > 0) {
      bloco.scrollTop = topo;
    }
  }
}

/**
 * Restaura o foco no elemento identificado por `data-foco-id`, se ainda existir.
 *
 * @param {ParentNode} listaSessoes
 * @param {string|null} focoAnterior
 */
function restaurarFoco(listaSessoes, focoAnterior) {
  if (focoAnterior === null) {
    return;
  }

  const alvo = listaSessoes.querySelector(
    `[data-foco-id="${CSS.escape(focoAnterior)}"]`
  );
  if (alvo instanceof HTMLElement) {
    alvo.focus({ preventScroll: true });
  }
}

/**
 * Cria o controlador de telas vinculado ao documento do painel.
 *
 * @param {Document} [documento]
 */
export function criarControladorDeTelas(documento = document) {
  const elementos = {
    resumoGeral: documento.getElementById("resumo-geral"),
    estadoCarregando: documento.getElementById("estado-carregando"),
    estadoVazio: documento.getElementById("estado-vazio"),
    estadoErro: documento.getElementById("estado-erro"),
    erroMensagem: documento.getElementById("erro-mensagem"),
    botaoTentarNovamente: documento.getElementById("botao-tentar-novamente"),
    estadoSucesso: documento.getElementById("estado-sucesso"),
    listaSessoes: documento.getElementById("lista-sessoes"),
  };

  /**
   * Alterna qual seção de estado de tela fica visível.
   *
   * @param {"carregando"|"vazio"|"erro"|"sucesso"} tela
   */
  function mostrarTela(tela) {
    elementos.estadoCarregando.hidden = tela !== "carregando";
    elementos.estadoVazio.hidden = tela !== "vazio";
    elementos.estadoErro.hidden = tela !== "erro";
    elementos.estadoSucesso.hidden = tela !== "sucesso";
  }

  function atualizarResumo(sessoes) {
    elementos.resumoGeral.textContent = textoDeResumoGeral(sessoes);
  }

  function mostrarCarregando() {
    mostrarTela("carregando");
  }

  function mostrarVazio() {
    elementos.listaSessoes.replaceChildren();
    mostrarTela("vazio");
  }

  /**
   * Exibe o estado de erro com mensagem segura e botão de nova tentativa.
   *
   * @param {unknown} erro
   */
  function mostrarErro(erro) {
    elementos.resumoGeral.textContent = "";
    elementos.erroMensagem.textContent = mensagemDeErro(erro);
    mostrarTela("erro");
  }

  /**
   * Substitui o conteúdo da árvore preservando foco e rolagem dos detalhes.
   *
   * @param {DocumentFragment} fragmento
   */
  function mostrarSucesso(fragmento) {
    const focoAnterior = documento.activeElement?.dataset?.focoId ?? null;
    const rolagensAnteriores = capturarRolagensDeDetalhe(
      elementos.listaSessoes
    );

    elementos.listaSessoes.replaceChildren(fragmento);
    mostrarTela("sucesso");
    restaurarRolagensDeDetalhe(elementos.listaSessoes, rolagensAnteriores);
    restaurarFoco(elementos.listaSessoes, focoAnterior);
  }

  function aoTentarNovamente(callback) {
    elementos.botaoTentarNovamente.addEventListener("click", callback);
  }

  return {
    conteinerDaLista: elementos.listaSessoes,
    atualizarResumo,
    mostrarCarregando,
    mostrarVazio,
    mostrarErro,
    mostrarSucesso,
    aoTentarNovamente,
  };
}
