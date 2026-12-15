// Erro inesperado de uma chamada ao git, com o comando, a pasta e o stderr na mensagem.

export class GitError extends Error {
  constructor(mensagem, opcoes) {
    super(mensagem, opcoes);
    this.name = "GitError";
  }
}
