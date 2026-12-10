// O que volta para quem pediu o teste: a saída inteira fica no registro; o resumo traz o começo, as linhas de falha e o
// fim. Função pura.

const FALHA = /\b(fail(ed|ure)?|error|erro|panic|not ok|exception)\b|✖|✗|×/i;

/**
 * @param {string} saida a saída completa
 * @param {{ inicio?: number, falhas?: number, fim?: number }} [limites]
 */
export function resumoDaSaida(saida, { inicio = 10, falhas = 60, fim = 50 } = {}) {
  const linhas = saida.replace(/\r\n/g, "\n").replace(/\n+$/, "").split("\n");
  if (linhas.length <= inicio + falhas + fim) return linhas.join("\n");
  const meio = linhas.slice(inicio, -fim);
  const deFalha = meio.filter((linha) => FALHA.test(linha));
  const cortadas = meio.length - Math.min(deFalha.length, falhas);
  return [
    ...linhas.slice(0, inicio),
    `[... ${cortadas} linhas cortadas; a saída inteira está no registro ...]`,
    ...deFalha.slice(0, falhas),
    ...(deFalha.length > falhas ? [`[... mais ${deFalha.length - falhas} linhas de falha no registro ...]`] : []),
    ...linhas.slice(-fim),
  ].join("\n");
}
