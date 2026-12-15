// Liga SIGINT e SIGTERM a um AbortController: o primeiro sinal aborta a execução (os filhos morrem e o registro é fechado).
// Devolve a função que remove os handlers; o segundo Ctrl+C, sem handler, encerra o processo de vez.

/**
 * @param {AbortController} controle
 * @param {Pick<NodeJS.Process, "once" | "off">} [processo]
 * @returns {() => void} desligar
 */
export function linkInterruption(controle, processo = process) {
  const sinais = ["SIGINT", "SIGTERM"];
  const aoInterromper = () => controle.abort();
  for (const sinal of sinais) processo.once(sinal, aoInterromper);
  return () => {
    for (const sinal of sinais) processo.off(sinal, aoInterromper);
  };
}
