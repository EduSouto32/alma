// Valida um agente da fonte neutra. Devolve todos os erros de uma vez; só com zero erros devolve o agente.

import { CAMPOS, CAPACIDADES, PORTES } from "./capacidades.mjs";
import { lerFrontmatter } from "./lerFrontmatter.mjs";

/**
 * @typedef {{ nome: string, descricao: string, ferramentas: string[], porte: string, corpo: string }} Agente
 * @param {string} texto o conteúdo do arquivo
 * @param {string} nomeDoArquivo o nome sem a extensão
 * @returns {{ valido: boolean, erros: string[], agente: Agente | null }}
 */
export function validarAgente(texto, nomeDoArquivo) {
  const { campos, corpo, erros } = lerFrontmatter(texto);

  for (const campo of Object.keys(campos)) {
    if (!CAMPOS.includes(campo)) erros.push(`campo desconhecido: \`${campo}\``);
  }
  for (const campo of CAMPOS) {
    if (!campos[campo]) erros.push(`campo faltando: \`${campo}\``);
  }

  if (campos.nome && campos.nome !== nomeDoArquivo) {
    erros.push(`nome \`${campos.nome}\` diferente do arquivo \`${nomeDoArquivo}\``);
  }

  const ferramentas = campos.ferramentas ? campos.ferramentas.split(",").map((f) => f.trim()) : [];
  for (const ferramenta of ferramentas) {
    if (!CAPACIDADES.includes(ferramenta)) {
      erros.push(`capacidade inválida: \`${ferramenta}\` (use ${CAPACIDADES.join(", ")})`);
    }
  }
  if (new Set(ferramentas).size !== ferramentas.length) erros.push("ferramentas: capacidade repetida");

  if (campos.porte && !PORTES.includes(campos.porte)) {
    erros.push(`porte inválido: \`${campos.porte}\` (use ${PORTES.join(" ou ")})`);
  }
  if (!corpo.trim()) erros.push("o corpo (as instruções) está vazio");

  if (erros.length > 0) return { valido: false, erros, agente: null };
  return { valido: true, erros: [], agente: { nome: campos.nome, descricao: campos.descricao, ferramentas, porte: campos.porte, corpo } };
}
