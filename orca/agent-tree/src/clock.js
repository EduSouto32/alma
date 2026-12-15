/**
 * Controls the timer that updates the duration of running agents every second.
 */

import { duracao } from "./treeDrawing.js";

/**
 * Creates a clock controller bound to the session list container.
 *
 * @param {ParentNode} container
 */
export function createClock(container) {
  let timerId = null;

  function parar() {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  /**
   * Updates only the duration text of running agents, every 1 s.
   */
  function updateRunningDurations() {
    const markers = container.querySelectorAll("[data-tempo-rodando]");

    if (markers.length === 0) {
      parar();
      return;
    }

    const nowMs = Date.now();
    for (const marker of markers) {
      const startMs = Number(marker.dataset.tempoRodando);
      if (Number.isFinite(startMs)) {
        marker.textContent = duracao(Math.max(0, nowMs - startMs));
      }
    }
  }

  /**
   * Starts the timer when there are running agents and stops it when there are none.
   */
  function sincronizar() {
    const hasRunning = container.querySelector("[data-tempo-rodando]") !== null;

    if (hasRunning && timerId === null) {
      timerId = window.setInterval(updateRunningDurations, 1000);
    } else if (!hasRunning) {
      parar();
    }
  }

  return {
    sincronizar,
    parar,
  };
}
