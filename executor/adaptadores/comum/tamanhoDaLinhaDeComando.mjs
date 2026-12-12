// O tamanho que o Windows mede na linha de comando montada a partir dos argumentos, com as aspas e barras escapadas
// como o libuv (Node) faz no spawn: aspas viram \", barras antes de aspas dobram, e o argumento com espaço, tab ou aspas vai entre aspas. Função pura.

function tamanhoDoArgumento(argumento) {
  if (argumento === "") return 2;
  if (!/[ \t"]/.test(argumento)) return argumento.length;
  let tamanho = 2; // as aspas que cercam
  let barras = 0;
  for (const caractere of argumento) {
    if (caractere === "\\") {
      barras += 1;
    } else if (caractere === '"') {
      tamanho += barras * 2 + 2; // barras dobradas, mais \"
      barras = 0;
    } else {
      tamanho += barras + 1;
      barras = 0;
    }
  }
  return tamanho + barras * 2; // barras do fim dobram, para não escaparem as aspas de fechar
}

/** @param {string[]} argumentos sem o nome do comando @returns {number} contando um espaço antes de cada argumento */
export function tamanhoDaLinhaDeComando(argumentos) {
  return argumentos.reduce((soma, argumento) => soma + 1 + tamanhoDoArgumento(argumento), 0);
}
