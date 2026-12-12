// Erro esperado: a promoção não é segura agora e nada foi tocado (código 2).

export class RecusaDaPromocao extends Error {
  constructor(mensagem, opcoes) {
    super(mensagem, opcoes);
    this.name = "RecusaDaPromocao";
  }
}
