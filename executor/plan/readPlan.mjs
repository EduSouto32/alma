// Reads the plan file and validates it. A read or JSON error becomes a plan error, with the path, never a swallowed exception.

import { readFile } from "node:fs/promises";
import { validatePlan } from "./validatePlan.mjs";

/**
 * @param {string} filePath
 * @param {(filePath: string) => Promise<string>} [read]
 * @returns {Promise<{ plano: import("./validatePlan.mjs").Plano | null } & ReturnType<typeof validatePlan>>}
 */
export async function readPlan(filePath, read = (p) => readFile(p, "utf8")) {
  let text;
  try {
    text = await read(filePath);
  } catch (error) {
    return { plano: null, valido: false, erros: [`${filePath}: could not read (${error.code ?? error.message})`], ondas: null };
  }

  let parsed;
  try {
    parsed = JSON.parse(text.replace(/^﻿/, ""));
  } catch (error) {
    return { plano: null, valido: false, erros: [`${filePath}: invalid JSON (${error.message})`], ondas: null };
  }

  const result = validatePlan(parsed);
  return { plano: result.valido ? parsed : null, ...result };
}
