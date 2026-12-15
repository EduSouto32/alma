// Reads and validates all agents in a folder of the neutral source. The errors of all of them come together.

import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { readAgent } from "./readAgent.mjs";

/**
 * @param {string} folder
 * @returns {Promise<{ errors: string[], agents: import("./validateAgent.mjs").Agent[] }>}
 */
export async function readAgents(folder) {
  let names;
  try {
    names = await readdir(folder);
  } catch (error) {
    return { errors: [`${folder}: could not read the folder (${error.code ?? error.message})`], agents: [] };
  }
  const files = names.filter((file) => file.endsWith(".md")).sort();
  const results = await Promise.all(files.map((file) => readAgent(join(folder, file))));
  return { errors: results.flatMap((result) => result.errors), agents: results.filter((result) => result.valid).map((result) => result.agent) };
}
