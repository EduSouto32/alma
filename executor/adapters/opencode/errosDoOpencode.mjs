// Erros próprios do adaptador do OpenCode. Prazo, saída, resposta, prompt grande e registro usam os de ../shared/errosDoAdaptador.mjs.
import { ErroDoAdaptador } from "../shared/errosDoAdaptador.mjs";

/** O OpenCode não tem sandbox do sistema e só roda papéis que não escrevem. */
export class ErroDePapelDeEscritaDoOpencode extends ErroDoAdaptador {
  constructor(papel) {
    super(`o opencode só roda em leitura; o papel "${papel}" escreve e foi recusado`);
    this.papel = papel;
  }
}

/** A cota grátis acabou. Sem isto o OpenCode fica tentando de novo, calado, até o prazo. */
export class ErroDeLimiteGratisDoOpencode extends ErroDoAdaptador {
  constructor(registro) {
    super(`a cota grátis do opencode acabou; registro em ${registro}`);
    this.registro = registro;
  }
}

/** O executável do OpenCode não foi encontrado no PATH. */
export class ErroDeOpencodeNaoEncontrado extends ErroDoAdaptador {
  constructor() {
    super("o executável do opencode não foi encontrado no PATH");
  }
}
