// O MEMORY.md é o índice da memória: uma linha por fato. Mesclar dois índices é unir as linhas sem duplicar.

const normalizada = (linha) => linha.trim();

/**
 * Mantém o índice `atual` como está e acrescenta no fim, na ordem, as linhas de `chegou` que ele ainda não tem.
 * Linhas em branco de `chegou` não entram. Função pura.
 * @param {string} atual  @param {string} chegou
 * @returns {string} o índice mesclado (igual a `atual` quando nada faltava)
 */
export function mesclarIndice(atual, chegou) {
  const jaTem = new Set(atual.split(/\r?\n/).map(normalizada));
  const faltam = [];
  for (const linha of chegou.split(/\r?\n/)) {
    const chave = normalizada(linha);
    if (chave === "" || jaTem.has(chave)) continue;
    jaTem.add(chave);
    faltam.push(linha.trimEnd());
  }
  if (faltam.length === 0) return atual;
  const base = atual === "" || atual.endsWith("\n") ? atual : `${atual}\n`;
  return `${base}${faltam.join("\n")}\n`;
}

/**
 * Acrescenta ao índice a linha de um arquivo que chegou como conflito: a linha do original com o link trocado e
 * " (conflito)" no fim (a descrição é reaproveitada); sem linha do original, uma linha simples. Função pura.
 * @param {string} indice  @param {string} original o caminho do original no índice  @param {string} conflito
 */
export function comLinhaDeConflito(indice, original, conflito) {
  const alvo = `(${original})`;
  const linhaDoOriginal = indice.split(/\r?\n/).find((linha) => linha.includes(alvo));
  const nova = linhaDoOriginal
    ? `${linhaDoOriginal.trimEnd().replace(alvo, `(${conflito})`)} (conflito)`
    : `- [${conflito}](${conflito}) (conflito)`;
  return mesclarIndice(indice, nova);
}
