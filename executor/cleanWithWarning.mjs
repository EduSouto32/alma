// Roda a limpeza do fim da execução. Se ela falhar, só avisa: o resultado e o código de saída já estão decididos
// e a falha de apagar uma pasta temporária não os muda nem os esconde.

/** @param {() => Promise<void>} limpar @param {(linha: string) => void} avisar */
export async function cleanWithWarning(limpar, avisar) {
  try {
    await limpar();
  } catch (erro) {
    avisar(`Aviso: não deu para apagar a pasta temporária do padrão (${erro.message}); apague-a à mão.`);
  }
}
