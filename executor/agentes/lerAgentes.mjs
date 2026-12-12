// Lê e valida todos os agentes de uma pasta da fonte neutra. Os erros de todos vêm juntos.

import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { lerAgente } from "./lerAgente.mjs";

/**
 * @param {string} pasta
 * @returns {Promise<{ erros: string[], agentes: import("./validarAgente.mjs").Agente[] }>}
 */
export async function lerAgentes(pasta) {
  let nomes;
  try {
    nomes = await readdir(pasta);
  } catch (erro) {
    return { erros: [`${pasta}: não deu para ler a pasta (${erro.code ?? erro.message})`], agentes: [] };
  }
  const arquivos = nomes.filter((arquivo) => arquivo.endsWith(".md")).sort();
  const lidos = await Promise.all(arquivos.map((arquivo) => lerAgente(join(pasta, arquivo))));
  return { erros: lidos.flatMap((lido) => lido.erros), agentes: lidos.filter((lido) => lido.valido).map((lido) => lido.agente) };
}
