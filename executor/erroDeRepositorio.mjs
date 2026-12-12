// Erro esperado: o diretório de trabalho não é um repositório git utilizável.

export class ErroDeRepositorio extends Error {
  /**
   * @param {string} mensagem
   * @param {ErrorOptions} [opcoes]
   */
  constructor(mensagem, opcoes) {
    super(mensagem, opcoes);
    this.name = "ErroDeRepositorio";
  }
}
