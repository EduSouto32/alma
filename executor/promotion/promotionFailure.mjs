// Falha da promoção depois de começar (check vermelho, hook, commit, interrupção, infraestrutura): código 1.
// `stash` é o SHA do estado guardado antes de desfazer, quando houve algo a guardar.
// `arvoreSuja` diz que a árvore do dono pode ter mudanças da promoção que não foram desfeitas.

export class PromotionFailure extends Error {
  /** @param {string} mensagem  @param {{ stash?: string | null, arvoreSuja?: boolean, interrompida?: boolean, cause?: unknown }} [opcoes] */
  constructor(mensagem, { stash = null, arvoreSuja = false, interrompida = false, cause } = {}) {
    super(mensagem, { cause });
    this.name = "PromotionFailure";
    this.stash = stash;
    this.arvoreSuja = arvoreSuja;
    this.interrompida = interrompida;
  }
}
