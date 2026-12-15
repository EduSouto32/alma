// Um ponto de encontro para testar simultaneidade sem depender da velocidade da máquina: segura quem chega até haver
// `quantos` juntos. Depois de aberto, segura mais um instante, para uma parte a mais (limite furado) aparecer na contagem.
import { setTimeout as esperar } from "node:timers/promises";

const ESPERA_MAXIMA_EM_MS = 30_000;
const FOLGA_EM_MS = 60;

/**
 * @param {number} quantos
 * @returns {() => Promise<void>} cada participante chama uma vez; se os outros não vierem, abre sozinho no prazo e a contagem do teste acusa
 */
export function rendezvousOf(quantos) {
  let chegaram = 0;
  let abrir;
  const aberto = new Promise((resolve) => { abrir = resolve; });
  return async () => {
    chegaram += 1;
    if (chegaram >= quantos) abrir();
    const prazo = new AbortController();
    await Promise.race([aberto, esperar(ESPERA_MAXIMA_EM_MS, undefined, { signal: prazo.signal }).catch(() => undefined)]);
    prazo.abort();
    await esperar(FOLGA_EM_MS);
  };
}
