// Erros próprios do adaptador do OpenCode. Prazo, saída, resposta, prompt grande e registro usam os de ../comum/errosDoAdaptador.mjs.
import { ErroDoAdaptador } from "../comum/errosDoAdaptador.mjs";

/** O OpenCode não tem sandbox do sistema e só roda papéis que não escrevem. */
export class ErroDePapelDeEscritaDoOpencode extends ErroDoAdaptador {
  constructor(papel) {
    super(`o opencode só roda em leitura; o papel "${papel}" escreve e foi recusado`);
    this.papel = papel;
  }
}

/** O executável do OpenCode não foi encontrado no PATH. */
export class ErroDeOpencodeNaoEncontrado extends ErroDoAdaptador {
  constructor() {
    super("o executável do opencode não foi encontrado no PATH");
  }
}
