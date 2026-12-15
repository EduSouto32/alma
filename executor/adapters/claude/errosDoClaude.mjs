// Erros do adaptador do Claude que o agy não tem. Prazo, saída, resposta, prompt grande e registro usam os de ../shared/errosDoAdaptador.mjs.
import { ErroDoAdaptador } from "../shared/errosDoAdaptador.mjs";

/** O Claude respondeu com is_error: o JSON diz o motivo no subtype (error_max_turns, error_during_execution...). */
export class ErroDeFalhaDoClaude extends ErroDoAdaptador {
  constructor(subtype, registro) {
    super(`o claude terminou com erro (${subtype}); registro em ${registro}`);
    this.subtype = subtype;
    this.registro = registro;
  }
}

/** O comando de check não cabe numa regra de permissão (parênteses ou quebra de linha a quebrariam) ou está vazio. */
export class ErroDeCheckInvalidoDoClaude extends ErroDoAdaptador {
  constructor(check, motivo) {
    super(`o check ${JSON.stringify(check)} não serve como regra de permissão do claude: ${motivo}`);
    this.check = check;
  }
}
