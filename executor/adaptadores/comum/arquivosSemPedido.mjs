// Compara o `git status --porcelain=v1 -z` de antes e depois de uma execução em leitura e devolve os caminhos que mudaram. Função pura.
// Renomeação e cópia ("R  novo\0antigo\0") contam os dois lados.
// Limite: arquivo já modificado antes e modificado de novo mantém a mesma linha de status e não aparece.

/** @returns {{ chave: string, caminhos: string[] }[]} */
function lerEntradas(texto) {
  const campos = texto.split("\0");
  const entradas = [];
  for (let i = 0; i < campos.length; i++) {
    const campo = campos[i];
    if (campo === "") continue;
    const caminhos = [campo.slice(3)];
    if (/[RC]/.test(campo.slice(0, 2)) && campos[i + 1]) caminhos.push(campos[++i]);
    entradas.push({ chave: `${campo.slice(0, 2)}\0${caminhos.join("\0")}`, caminhos });
  }
  return entradas;
}

/** @param {string} antes @param {string} depois @returns {string[]} caminhos, sem repetição, em ordem */
export function arquivosSemPedido(antes, depois) {
  const entradasAntes = lerEntradas(antes);
  const entradasDepois = lerEntradas(depois);
  const chavesAntes = new Set(entradasAntes.map((e) => e.chave));
  const chavesDepois = new Set(entradasDepois.map((e) => e.chave));
  const mudadas = [
    ...entradasDepois.filter((e) => !chavesAntes.has(e.chave)),
    ...entradasAntes.filter((e) => !chavesDepois.has(e.chave)),
  ];
  return [...new Set(mudadas.flatMap((e) => e.caminhos))];
}
