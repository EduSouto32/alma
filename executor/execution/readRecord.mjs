// Reads the record of an execution from <folder>/execucao.json.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { roleExists } from "../plan/roles.mjs";
import { ExecutionError } from "./executionError.mjs";
import { stateExists } from "./partState.mjs";
import { RECORD_FILE } from "./executionRecord.mjs";

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function filledText(value) {
  return typeof value === "string" && value.trim() !== "";
}

/**
 * Reads and parses `<folder>/execucao.json`; a read failure, broken JSON or an invalid shape throws ExecutionError with the path.
 * @param {string} folder
 * @returns {Promise<import("./executionRecord.mjs").RegistroDaExecucao>}
 */
export async function readRecord(folder) {
  if (!filledText(folder)) {
    throw new ExecutionError("invalid folder: provide the path of the execution folder");
  }

  const filePath = path.join(folder, RECORD_FILE);
  let text;
  try {
    text = await readFile(filePath, "utf8");
  } catch (error) {
    throw new ExecutionError(`${filePath}: could not read (${error.code ?? error.message})`, { cause: error });
  }

  let record;
  try {
    record = JSON.parse(text.replace(/^﻿/, ""));
  } catch (error) {
    throw new ExecutionError(`${filePath}: invalid JSON (${error.message})`, { cause: error });
  }

  if (!isObject(record) || !filledText(record.id) || !Array.isArray(record.partes)) {
    throw new ExecutionError(`${filePath}: invalid execution record`);
  }

  validateParts(record.partes, filePath);

  return record;
}

function validateParts(parts, filePath) {
  const seenIds = new Set();
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index];
    const where = `partes[${index}]`;
    if (!isObject(part)) {
      throw new ExecutionError(`${filePath}: ${where} invalid`);
    }
    if (!filledText(part.id)) {
      throw new ExecutionError(`${filePath}: ${where}.id invalid`);
    }
    if (seenIds.has(part.id)) {
      throw new ExecutionError(`${filePath}: ${where}.id repeated (${JSON.stringify(part.id)})`);
    }
    seenIds.add(part.id);
    if (typeof part.papel !== "string" || !roleExists(part.papel)) {
      throw new ExecutionError(`${filePath}: ${where}.papel invalid (${JSON.stringify(part.papel)})`);
    }
    if (!stateExists(part.estado)) {
      throw new ExecutionError(`${filePath}: ${where}.estado invalid (${JSON.stringify(part.estado)})`);
    }
  }
}
