// Validates an agent of the neutral source. Returns all errors at once; only with zero errors does it return the agent.

import { FIELDS, CAPABILITIES, SIZES } from "./capabilities.mjs";
import { readFrontmatter } from "./readFrontmatter.mjs";

/**
 * @typedef {{ nome: string, descricao: string, ferramentas: string[], porte: string, corpo: string }} Agente
 * @param {string} text the file content
 * @param {string} fileName the name without the extension
 * @returns {{ valido: boolean, erros: string[], agente: Agente | null }}
 */
export function validateAgent(text, fileName) {
  const { campos, corpo, erros } = readFrontmatter(text);

  for (const field of Object.keys(campos)) {
    if (!FIELDS.includes(field)) erros.push(`unknown field: \`${field}\``);
  }
  for (const field of FIELDS) {
    if (!campos[field]) erros.push(`missing field: \`${field}\``);
  }

  if (campos.nome && campos.nome !== fileName) {
    erros.push(`name \`${campos.nome}\` differs from the file \`${fileName}\``);
  }

  const ferramentas = campos.ferramentas ? campos.ferramentas.split(",").map((f) => f.trim()) : [];
  for (const tool of ferramentas) {
    if (!CAPABILITIES.includes(tool)) {
      erros.push(`invalid capability: \`${tool}\` (use ${CAPABILITIES.join(", ")})`);
    }
  }
  if (new Set(ferramentas).size !== ferramentas.length) erros.push("ferramentas: repeated capability");

  if (campos.porte && !SIZES.includes(campos.porte)) {
    erros.push(`invalid size: \`${campos.porte}\` (use ${SIZES.join(" or ")})`);
  }
  if (!corpo.trim()) erros.push("the body (the instructions) is empty");

  if (erros.length > 0) return { valido: false, erros, agente: null };
  return { valido: true, erros: [], agente: { nome: campos.nome, descricao: campos.descricao, ferramentas, porte: campos.porte, corpo } };
}
