// Reads and validates all agents in a folder of the neutral source. The errors of all of them come together.

import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { readAgent } from "./readAgent.mjs";

/**
 * @param {string} folder
 * @returns {Promise<{ erros: string[], agentes: import("./validateAgent.mjs").Agente[] }>}
 */
export async function readAgents(folder) {
  let names;
  try {
    names = await readdir(folder);
  } catch (error) {
    return { erros: [`${folder}: could not read the folder (${error.code ?? error.message})`], agentes: [] };
  }
  const files = names.filter((file) => file.endsWith(".md")).sort();
  const results = await Promise.all(files.map((file) => readAgent(join(folder, file))));
  return { erros: results.flatMap((result) => result.erros), agentes: results.filter((result) => result.valido).map((result) => result.agente) };
}
