// Erros tipados do adaptador do agy. Quem chama decide por tipo: prazo esgotado, saída não-zero ou resposta inválida.

export class ErroDoAgy extends Error {
  constructor(mensagem, opcoes) {
    super(mensagem, opcoes);
    this.name = new.target.name;
    /** @type {string[]} preenchido por rodarNoAgy em leitura */
    this.arquivosSemPedido = [];
  }
}

/** O agy não terminou no prazo e a árvore de processos foi morta. */
export class ErroDePrazoDoAgy extends ErroDoAgy {
  constructor(prazoEmMs, registro) {
    super(`o agy passou do prazo de ${prazoEmMs} ms e foi encerrado; registro em ${registro}`);
    this.prazoEmMs = prazoEmMs;
    this.registro = registro;
  }
}

/** O agy terminou com código diferente de zero. */
export class ErroDeSaidaDoAgy extends ErroDoAgy {
  constructor(codigo, registro) {
    super(`o agy terminou com código ${codigo}; registro em ${registro}`);
    this.codigo = codigo;
    this.registro = registro;
  }
}

/** A saída não é o JSON esperado, ou não traz um structured_output no formato do esquema. */
export class ErroDeRespostaDoAgy extends ErroDoAgy {
  constructor(motivo, registro) {
    super(`resposta do agy inválida: ${motivo}; registro em ${registro}`);
    this.motivo = motivo;
    this.registro = registro;
  }
}

/** A linha de comando montada (prompt com aspas escapadas) passa do teto seguro; o agy só recebe o prompt como argumento. */
export class ErroDePromptGrandeDemaisDoAgy extends ErroDoAgy {
  constructor(tamanho, teto) {
    super(`a linha de comando do agy teria ${tamanho} caracteres e o teto é ${teto}; encurte a tarefa ou divida a parte`);
    this.tamanho = tamanho;
    this.teto = teto;
  }
}

/** O registro (ou o esquema ao lado dele) ficaria dentro da pasta da parte, onde o Gemini lê, escreve e aparece no diff. */
export class ErroDeRegistroDentroDaPastaDoAgy extends ErroDoAgy {
  constructor(registro, pasta) {
    super(`o registro ${registro} precisa ficar fora da pasta da parte ${pasta}`);
    this.registro = registro;
    this.pasta = pasta;
  }
}
