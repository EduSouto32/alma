// A montagem dos adaptadores falhou por algo que o usuário corrige (agente inválido, CLAUDE.md ausente, check que não serve).

export class ErroDeMontagemDosAdaptadores extends Error {
  constructor(mensagem, opcoes) {
    super(mensagem, opcoes);
    this.name = "ErroDeMontagemDosAdaptadores";
  }
}
