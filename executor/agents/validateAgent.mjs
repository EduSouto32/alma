// Valida um agente da fonte neutra. Devolve todos os erros de uma vez; só com zero erros devolve o agente.

import { FIELDS, CAPABILITIES, SIZES } from "./capabilities.mjs";
import { readFrontmatter } from "./readFrontmatter.mjs";

/**
 * @typedef {{ nome: string, descricao: string, ferramentas: string[], porte: string, corpo: string }} Agente
 * @param {string} texto o conteúdo do arquivo
 * @param {string} nomeDoArquivo o nome sem a extensão
 * @returns {{ valido: boolean, erros: string[], agente: Agente | null }}
 */
export function validateAgent(texto, nomeDoArquivo) {
  const { campos, corpo, erros } = readFrontmatter(texto);

  for (const campo of Object.keys(campos)) {
    if (!FIELDS.includes(campo)) erros.push(`campo desconhecido: \`${campo}\``);
  }
  for (const campo of FIELDS) {
    if (!campos[campo]) erros.push(`campo faltando: \`${campo}\``);
  }

  if (campos.nome && campos.nome !== nomeDoArquivo) {
    erros.push(`nome \`${campos.nome}\` diferente do arquivo \`${nomeDoArquivo}\``);
  }

  const ferramentas = campos.ferramentas ? campos.ferramentas.split(",").map((f) => f.trim()) : [];
  for (const ferramenta of ferramentas) {
    if (!CAPABILITIES.includes(ferramenta)) {
      erros.push(`capacidade inválida: \`${ferramenta}\` (use ${CAPABILITIES.join(", ")})`);
    }
  }
  if (new Set(ferramentas).size !== ferramentas.length) erros.push("ferramentas: capacidade repetida");

  if (campos.porte && !SIZES.includes(campos.porte)) {
    erros.push(`porte inválido: \`${campos.porte}\` (use ${SIZES.join(" ou ")})`);
  }
  if (!corpo.trim()) erros.push("o corpo (as instruções) está vazio");

  if (erros.length > 0) return { valido: false, erros, agente: null };
  return { valido: true, erros: [], agente: { nome: campos.nome, descricao: campos.descricao, ferramentas, porte: campos.porte, corpo } };
}
