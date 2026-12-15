// Erro esperado no ciclo de vida e no registro de uma execução (id, transição de estado ou leitura/gravação).

export class ExecutionError extends Error {
  /**
   * @param {string} mensagem
   * @param {ErrorOptions} [opcoes]
   */
  constructor(mensagem, opcoes) {
    super(mensagem, opcoes);
    this.name = "ExecutionError";
  }
}
