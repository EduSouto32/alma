// Splits the frontmatter (`key: value`, one per line) from the body of an agent file. Pure: text only.

/**
 * @param {string} text
 * @returns {{ campos: Record<string, string>, corpo: string, erros: string[] }}
 */
export function readFrontmatter(text) {
  const parts = text.replace(/^﻿/, "").replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!parts) return { campos: {}, corpo: "", erros: ["the file must start with a frontmatter between `---` lines"] };

  const campos = Object.create(null); // no prototype: `constructor` and `__proto__` are common keys
  const erros = [];
  for (const line of parts[1].split("\n")) {
    const separator = line.indexOf(": ");
    if (separator <= 0) {
      erros.push(`frontmatter: line without \`key: value\` (${JSON.stringify(line)})`);
      continue;
    }
    const key = line.slice(0, separator);
    if (key in campos) erros.push(`frontmatter: field \`${key}\` repeated`);
    campos[key] = line.slice(separator + 2).trim();
  }
  return { campos, corpo: parts[2], erros };
}
