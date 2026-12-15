/**
 * Ponto de entrada do painel: inicializa e conecta estado, telas, renderização,
 * relógio e comunicação com o worker do plugin Orca.
 */

import { criarElementoDeSessao } from "./desenharSessao.js";
import { criarEstadoDoPainel } from "./estadoDoPainel.js";
import { criarRelogio } from "./relogio.js";
import { criarControladorDeTelas } from "./telas.js";

/**
 * Obtém o canal do plugin no ambiente do Orca.
 *
 * @returns {{ request: Function, on: Function } | null}
 */
function obterPluginOrca() {
  const plugin = globalThis.orca?.plugin;
  if (
    plugin &&
    typeof plugin.request === "function" &&
    typeof plugin.on === "function"
  ) {
    return plugin;
  }

  return null;
}

function inicializar() {
  const telas = criarControladorDeTelas();
  const estado = criarEstadoDoPainel();
  const relogio = criarRelogio(telas.conteinerDaLista);
  let cancelarAssinatura = null;

  function aoAlternarExpansao(sessaoId, estavaRecolhida) {
    estado.alternarExpansaoDaSessao(sessaoId, estavaRecolhida);
    renderizarArvore(new Set());
  }

  function aoAlternarSelecaoDoAgente(chave) {
    estado.alternarSelecaoDoAgente(chave);
    renderizarArvore(new Set());
  }

  /**
   * Renderiza o conjunto atual de sessões preservando foco e rolagem dos detalhes.
   *
   * @param {Set<string>} novosAgentes
   */
  function renderizarArvore(novosAgentes) {
    const sessoes = estado.obterSessoes();
    telas.atualizarResumo(sessoes);

    if (sessoes.length === 0) {
      relogio.parar();
      telas.mostrarVazio();
      return;
    }

    const agoraMs = Date.now();
    const geradoEm = estado.obterGeradoEm();
    const fragmento = document.createDocumentFragment();

    for (const sessao of sessoes) {
      fragmento.append(
        criarElementoDeSessao({
          sessao,
          agoraMs,
          geradoEm,
          recolhida: estado.sessaoEstaRecolhida(sessao),
          novosAgentes,
          agenteEstaSelecionado: estado.agenteEstaSelecionado,
          aoAlternarExpansao,
          aoAlternarSelecaoDoAgente,
        })
      );
    }

    telas.mostrarSucesso(fragmento);
    relogio.sincronizar();
  }

  function aplicarDados(dados) {
    const novosAgentes = estado.aplicarDados(dados);
    renderizarArvore(novosAgentes);
  }

  function exibirErro(erro) {
    relogio.parar();
    telas.mostrarErro(erro);
  }

  /**
   * Garante a assinatura única do evento de atualização do plugin.
   *
   * @param {{ on: Function }} plugin
   */
  function garantirAssinatura(plugin) {
    if (cancelarAssinatura !== null) {
      return;
    }

    const retorno = plugin.on("arvore.mudou", (dados) => {
      aplicarDados(dados);
    });

    cancelarAssinatura = typeof retorno === "function" ? retorno : () => {};
  }

  /**
   * Solicita o estado inicial da árvore ao worker do plugin.
   */
  async function carregarArvore() {
    telas.mostrarCarregando();

    const plugin = obterPluginOrca();
    if (!plugin) {
      exibirErro("API do plugin Orca indisponível neste contexto.");
      return;
    }

    garantirAssinatura(plugin);

    try {
      const dados = await plugin.request("arvore.get");
      aplicarDados(dados);
    } catch (erro) {
      exibirErro(erro);
    }
  }

  telas.aoTentarNovamente(() => {
    void carregarArvore();
  });

  window.addEventListener("beforeunload", () => {
    relogio.parar();
    if (typeof cancelarAssinatura === "function") {
      cancelarAssinatura();
    }
  });

  void carregarArvore();
}

inicializar();
