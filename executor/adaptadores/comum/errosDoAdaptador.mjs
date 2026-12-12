// Erros tipados dos adaptadores de CLI (agy, claude). O nome do CLI entra no texto; quem chama decide pelo tipo.

export class ErroDoAdaptador extends Error {
  constructor(mensagem, opcoes) {
    super(mensagem, opcoes);
    this.name = new.target.name;
    /** @type {string[]} preenchido pelo adaptador em leitura */
    this.arquivosSemPedido = [];
  }
}

/** O CLI não terminou no prazo e a árvore de processos foi morta. */
export class ErroDePrazoDoAdaptador extends ErroDoAdaptador {
  constructor(cli, prazoEmMs, registro) {
    super(`o ${cli} passou do prazo de ${prazoEmMs} ms e foi encerrado; registro em ${registro}`);
    this.cli = cli;
    this.prazoEmMs = prazoEmMs;
    this.registro = registro;
  }
}

/** O CLI terminou com código diferente de zero. */
export class ErroDeSaidaDoAdaptador extends ErroDoAdaptador {
  constructor(cli, codigo, registro) {
    super(`o ${cli} terminou com código ${codigo}; registro em ${registro}`);
    this.cli = cli;
    this.codigo = codigo;
    this.registro = registro;
  }
}

/** A saída não é o JSON esperado, ou não traz um structured_output no formato do esquema. */
export class ErroDeRespostaDoAdaptador extends ErroDoAdaptador {
  constructor(cli, motivo, registro) {
    super(`resposta do ${cli} inválida: ${motivo}; registro em ${registro}`);
    this.cli = cli;
    this.motivo = motivo;
    this.registro = registro;
  }
}

/** A linha de comando montada passa do teto seguro do sistema. */
export class ErroDePromptGrandeDemaisDoAdaptador extends ErroDoAdaptador {
  constructor(cli, tamanho, teto) {
    super(`a linha de comando do ${cli} teria ${tamanho} caracteres e o teto é ${teto}; encurte a tarefa ou divida a parte`);
    this.cli = cli;
    this.tamanho = tamanho;
    this.teto = teto;
  }
}

/** O registro (ou o esquema ao lado dele) ficaria dentro da pasta da parte, onde o agente lê, escreve e aparece no diff. */
export class ErroDeRegistroDentroDaPastaDoAdaptador extends ErroDoAdaptador {
  constructor(cli, registro, pasta) {
    super(`o registro ${registro} precisa ficar fora da pasta da parte ${pasta}`);
    this.cli = cli;
    this.registro = registro;
    this.pasta = pasta;
  }
}
