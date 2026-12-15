// Erro esperado: o diretório de trabalho não é um repositório git utilizável.

export class RepositoryError extends Error {
  /**
   * @param {string} mensagem
   * @param {ErrorOptions} [opcoes]
   */
  constructor(mensagem, opcoes) {
    super(mensagem, opcoes);
    this.name = "RepositoryError";
  }
}
