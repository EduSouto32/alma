// Separa a saída de `git status --porcelain --ignored` em mudanças reais e arquivos ignorados ("!!"). Função pura.

/** @returns {{ mudancas: string[], ignorados: string[] }} mudancas com o código ("?? x"); ignorados só com o caminho */
export function readStatus(texto) {
  const mudancas = [];
  const ignorados = [];
  for (const linha of texto.split(/\r?\n/)) {
    if (linha.trim() === "") continue;
    if (linha.startsWith("!! ")) ignorados.push(linha.slice(3));
    else mudancas.push(linha);
  }
  return { mudancas, ignorados };
}
