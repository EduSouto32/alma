// Reads the plan file and validates it. A read or JSON error becomes a plan error, with the path, never a swallowed exception.

import { readFile } from "node:fs/promises";
import { validatePlan } from "./validatePlan.mjs";

/**
 * @param {string} filePath
 * @param {(filePath: string) => Promise<string>} [read]
 * @returns {Promise<{ plan: import("./validatePlan.mjs").Plan | null } & ReturnType<typeof validatePlan>>}
 */
export async function readPlan(filePath, read = (p) => readFile(p, "utf8")) {
  let text;
  try {
    text = await read(filePath);
  } catch (error) {
    return { plan: null, valid: false, errors: [`${filePath}: could not read (${error.code ?? error.message})`], waves: null };
  }

  let parsed;
  try {
    parsed = JSON.parse(text.replace(/^﻿/, ""));
  } catch (error) {
    return { plan: null, valid: false, errors: [`${filePath}: invalid JSON (${error.message})`], waves: null };
  }

  const result = validatePlan(parsed);
  return { plan: result.valid ? parsed : null, ...result };
}
