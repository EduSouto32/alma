// Roda a tarefa para cada item com no máximo `limite` ao mesmo tempo e devolve os resultados na ordem dos itens.
// Se uma tarefa falha, não começa nenhuma nova, espera as que já estão rodando e então relança o primeiro erro.

/**
 * @template T, R
 * @param {T[]} itens
 * @param {number} limite
 * @param {(item: T, indice: number) => Promise<R>} tarefa
 * @returns {Promise<R[]>}
 */
export async function rodarComLimite(itens, limite, tarefa) {
  if (!Number.isInteger(limite) || limite < 1) throw new RangeError(`limite inválido: ${limite}`);
  const resultados = new Array(itens.length);
  let proximo = 0;
  let falhou = false;
  let primeiroErro;
  async function trabalhar() {
    while (!falhou && proximo < itens.length) {
      const indice = proximo++;
      try {
        resultados[indice] = await tarefa(itens[indice], indice);
      } catch (erro) {
        if (!falhou) primeiroErro = erro;
        falhou = true;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, trabalhar));
  if (falhou) throw primeiroErro;
  return resultados;
}
