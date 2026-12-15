// Como o CLAUDE.md de cada conta do Claude importa o padrão da alma. Funções puras.
import { relative, sep } from "node:path";

/** A linha de importação: pelo atalho `~` quando a alma mora na pasta do usuário, senão pelo caminho inteiro. */
export function importacaoDe(fonte, casa) {
  const dentroDaCasa = relative(casa, fonte);
  const caminho = dentroDaCasa.startsWith("..") || dentroDaCasa === fonte ? fonte : `~/${dentroDaCasa}`;
  return `@${caminho.split(sep).join("/")}`;
}

// Uma importação antiga do padrão, de antes da alma (`@~/.claude/CLAUDE.md`) ou de outra pasta da alma.
const IMPORTACAO_ANTIGA = /^@\S*(?:\.claude|alma)\/CLAUDE\.md[ \t]*$/m;

/** O CLAUDE.md já importa o padrão (nesta pasta da alma ou numa antiga)? */
export function jaImportaOPadrao(texto, importacao) {
  return texto.split(/\r?\n/).some((linha) => linha.trim() === importacao) || IMPORTACAO_ANTIGA.test(texto);
}

/**
 * O CLAUDE.md de uma conta com a importação do padrão: troca uma importação antiga ou acrescenta no topo,
 * sem mexer no resto (o que a pessoa escreveu só para aquela conta fica).
 * @param {string | null} atual  @returns {{ texto: string, mudou: boolean }}
 */
export function comImportacao(atual, importacao) {
  const texto = atual ?? "";
  if (texto.split(/\r?\n/).some((linha) => linha.trim() === importacao)) return { texto, mudou: false };
  if (IMPORTACAO_ANTIGA.test(texto)) return { texto: texto.replace(IMPORTACAO_ANTIGA, importacao), mudou: true };
  return { texto: texto ? `${importacao}\n\n${texto}` : `${importacao}\n`, mudou: true };
}
