// Erros próprios do adaptador do OpenCode. Prazo, saída, resposta, prompt grande e registro usam os de ../shared/adapterErrors.mjs.
import { AdapterError } from "../shared/adapterErrors.mjs";

/** O OpenCode não tem sandbox do sistema e só roda papéis que não escrevem. */
export class OpencodeWriteRoleError extends AdapterError {
  constructor(papel) {
    super(`o opencode só roda em leitura; o papel "${papel}" escreve e foi recusado`);
    this.papel = papel;
  }
}

/** A cota grátis acabou. Sem isto o OpenCode fica tentando de novo, calado, até o prazo. */
export class OpencodeFreeLimitError extends AdapterError {
  constructor(registro) {
    super(`a cota grátis do opencode acabou; registro em ${registro}`);
    this.registro = registro;
  }
}

/** O executável do OpenCode não foi encontrado no PATH. */
export class OpencodeNotFoundError extends AdapterError {
  constructor() {
    super("o executável do opencode não foi encontrado no PATH");
  }
}
