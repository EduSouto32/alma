// Separa o frontmatter (`chave: valor`, uma por linha) do corpo de um arquivo de agente. Puro: só texto.

/**
 * @param {string} texto
 * @returns {{ campos: Record<string, string>, corpo: string, erros: string[] }}
 */
export function readFrontmatter(texto) {
  const partes = texto.replace(/^﻿/, "").replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!partes) return { campos: {}, corpo: "", erros: ["o arquivo precisa começar com um frontmatter entre linhas `---`"] };

  const campos = Object.create(null); // sem protótipo: `constructor` e `__proto__` são chaves comuns
  const erros = [];
  for (const linha of partes[1].split("\n")) {
    const separador = linha.indexOf(": ");
    if (separador <= 0) {
      erros.push(`frontmatter: linha sem \`chave: valor\` (${JSON.stringify(linha)})`);
      continue;
    }
    const chave = linha.slice(0, separador);
    if (chave in campos) erros.push(`frontmatter: campo \`${chave}\` repetido`);
    campos[chave] = linha.slice(separador + 2).trim();
  }
  return { campos, corpo: partes[2], erros };
}
