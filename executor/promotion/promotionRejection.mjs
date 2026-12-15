// Erro esperado: a promoção não é segura agora e nada foi tocado (código 2).

export class PromotionRejection extends Error {
  constructor(mensagem, opcoes) {
    super(mensagem, opcoes);
    this.name = "PromotionRejection";
  }
}
