// Fila de uma tarefa por vez: quem pede espera as anteriores terminarem. Serve às operações que mexem no repositório
// e ao registro da execução, que têm um escritor só.

/** @returns {<T>(tarefa: () => Promise<T> | T) => Promise<T>} */
export function createSerialQueue() {
  let anterior = Promise.resolve();
  return (tarefa) => {
    const execucao = anterior.then(tarefa);
    // A falha é de quem pediu a tarefa (a promessa devolvida a ele rejeita); a fila só segue para a próxima.
    anterior = execucao.then(() => {}, () => {});
    return execucao;
  };
}
