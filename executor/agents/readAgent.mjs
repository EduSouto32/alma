// Reads an agent file and validates it. A read error becomes an agent error, with the path, never a swallowed exception.

import { readFile } from "node:fs/promises";
import { basename, extname } from "node:path";
import { validateAgent } from "./validateAgent.mjs";

/**
 * @param {string} filePath
 * @param {(filePath: string) => Promise<string>} [read]
 * @returns {Promise<ReturnType<typeof validateAgent>>}
 */
export async function readAgent(filePath, read = (p) => readFile(p, "utf8")) {
  let text;
  try {
    text = await read(filePath);
  } catch (error) {
    return { valid: false, errors: [`${filePath}: could not read (${error.code ?? error.message})`], agent: null };
  }
  const result = validateAgent(text, basename(filePath, extname(filePath)));
  return { ...result, errors: result.errors.map((error) => `${filePath}: ${error}`) };
}
