// As mudanças da saída de `git diff --raw -z --no-renames`: caminho e modos antigo e novo. Função pura.
// Sem renomeação, cada entrada é ":<modo antigo> <modo novo> <sha antigo> <sha novo> <status>\0<caminho>\0".

/** @returns {{ caminho: string, modoAntigo: string, modoNovo: string }[]} */
export function lerMudancasDoDiff(saida) {
  const campos = saida.split("\0");
  const mudancas = [];
  for (let i = 0; i + 1 < campos.length; i += 2) {
    const cabecalho = campos[i];
    if (!cabecalho.startsWith(":")) continue;
    const [modoAntigo, modoNovo] = cabecalho.slice(1).split(" ");
    mudancas.push({ caminho: campos[i + 1], modoAntigo, modoNovo });
  }
  return mudancas;
}
