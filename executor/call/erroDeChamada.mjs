/** A chamada foi recusada antes de qualquer IA rodar: uso errado, pasta imprópria ou material que não pode sair. */
export class ErroDeChamada extends Error {
  constructor(mensagem, opcoes) {
    super(mensagem, opcoes);
    this.name = new.target.name;
  }
}
