// Splits the frontmatter (`key: value`, one per line) from the body of an agent file. Pure: text only.

/**
 * @param {string} text
 * @returns {{ fields: Record<string, string>, body: string, errors: string[] }}
 */
export function readFrontmatter(text) {
  const parts = text.replace(/^﻿/, "").replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!parts) return { fields: {}, body: "", errors: ["the file must start with a frontmatter between `---` lines"] };

  const fields = Object.create(null); // no prototype: `constructor` and `__proto__` are common keys
  const errors = [];
  for (const line of parts[1].split("\n")) {
    const separator = line.indexOf(": ");
    if (separator <= 0) {
      errors.push(`frontmatter: line without \`key: value\` (${JSON.stringify(line)})`);
      continue;
    }
    const key = line.slice(0, separator);
    if (key in fields) errors.push(`frontmatter: field \`${key}\` repeated`);
    fields[key] = line.slice(separator + 2).trim();
  }
  return { fields, body: parts[2], errors };
}
