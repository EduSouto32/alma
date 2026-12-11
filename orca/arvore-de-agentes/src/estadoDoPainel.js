/**
 * Estado local do painel: sessões, seleção de agente e expansão de sessões.
 * Sem acesso a DOM nem relógio interno.
 */

import {
  chaveDoAgente,
  normalizarPacoteDeDados,
  obterAgentesDaSessao,
  textoSeguro,
} from "./normalizarDados.js";

/**
 * Cria uma instância isolada do estado do painel.
 */
export function criarEstadoDoPainel() {
  let sessoes = [];
  let geradoEm = null;
  let agenteSelecionadoChave = null;
  let primeiraCargaConcluida = false;
  let agentesConhecidos = new Set();
  const sessoesExpandidasManualmente = new Map();
  const ultimoEstadoDasSessoes = new Map();

  /**
   * Processa um pacote recebido do plugin e devolve as chaves dos agentes novos.
   *
   * @param {unknown} dados
   * @returns {Set<string>}
   */
  function aplicarDados(dados) {
    const pacote = normalizarPacoteDeDados(dados);
    const novosAgentes = new Set();
    const chavesAtuais = new Set();

    for (const sessao of pacote.sessoes) {
      const sessaoId = textoSeguro(sessao?.id);

      for (const agente of obterAgentesDaSessao(sessao)) {
        const chave = chaveDoAgente(sessaoId, textoSeguro(agente?.id));
        chavesAtuais.add(chave);

        if (primeiraCargaConcluida && !agentesConhecidos.has(chave)) {
          novosAgentes.add(chave);
        }
      }
    }

    agentesConhecidos = chavesAtuais;

    if (
      agenteSelecionadoChave !== null &&
      !chavesAtuais.has(agenteSelecionadoChave)
    ) {
      agenteSelecionadoChave = null;
    }

    sessoes = pacote.sessoes;
    geradoEm = pacote.geradoEm;
    primeiraCargaConcluida = true;

    return novosAgentes;
  }

  /**
   * Determina se uma sessão deve estar recolhida.
   * Sessões "parada" começam recolhidas; sessões "trabalhando" começam abertas.
   *
   * @param {object} sessao
   * @returns {boolean}
   */
  function sessaoEstaRecolhida(sessao) {
    const id = textoSeguro(sessao?.id);
    const estadoAtual =
      sessao?.estado === "trabalhando" ? "trabalhando" : "parada";
    const estadoAnterior = ultimoEstadoDasSessoes.get(id);

    if (estadoAnterior !== undefined && estadoAnterior !== estadoAtual) {
      sessoesExpandidasManualmente.delete(id);
    }

    ultimoEstadoDasSessoes.set(id, estadoAtual);

    if (sessoesExpandidasManualmente.has(id)) {
      return !sessoesExpandidasManualmente.get(id);
    }

    return estadoAtual === "parada";
  }

  /**
   * Registra a alternância manual de expansão de uma sessão.
   *
   * @param {string} sessaoId
   * @param {boolean} estavaRecolhida
   */
  function alternarExpansaoDaSessao(sessaoId, estavaRecolhida) {
    sessoesExpandidasManualmente.set(sessaoId, estavaRecolhida);
  }

  /**
   * Alterna a seleção de um agente na árvore.
   *
   * @param {string} chave
   */
  function alternarSelecaoDoAgente(chave) {
    agenteSelecionadoChave = agenteSelecionadoChave === chave ? null : chave;
  }

  return {
    obterSessoes: () => sessoes,
    obterGeradoEm: () => geradoEm,
    agenteEstaSelecionado: (chave) => agenteSelecionadoChave === chave,
    aplicarDados,
    sessaoEstaRecolhida,
    alternarExpansaoDaSessao,
    alternarSelecaoDoAgente,
  };
}
