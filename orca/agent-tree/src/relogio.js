/**
 * Controla o temporizador que atualiza a cada segundo a duração dos agentes rodando.
 */

import { duracao } from "./desenhoDaArvore.js";

/**
 * Cria um controlador de relógio vinculado ao contêiner da lista de sessões.
 *
 * @param {ParentNode} conteiner
 */
export function criarRelogio(conteiner) {
  let temporizadorId = null;

  function parar() {
    if (temporizadorId !== null) {
      window.clearInterval(temporizadorId);
      temporizadorId = null;
    }
  }

  /**
   * Atualiza a cada 1 s apenas o texto de duração dos agentes em execução.
   */
  function atualizarTemposEmExecucao() {
    const marcadores = conteiner.querySelectorAll("[data-tempo-rodando]");

    if (marcadores.length === 0) {
      parar();
      return;
    }

    const agoraMs = Date.now();
    for (const marcador of marcadores) {
      const inicioMs = Number(marcador.dataset.tempoRodando);
      if (Number.isFinite(inicioMs)) {
        marcador.textContent = duracao(Math.max(0, agoraMs - inicioMs));
      }
    }
  }

  /**
   * Liga o temporizador quando há agentes rodando e desliga quando não há.
   */
  function sincronizar() {
    const temRodando = conteiner.querySelector("[data-tempo-rodando]") !== null;

    if (temRodando && temporizadorId === null) {
      temporizadorId = window.setInterval(atualizarTemposEmExecucao, 1000);
    } else if (!temRodando) {
      parar();
    }
  }

  return {
    sincronizar,
    parar,
  };
}
