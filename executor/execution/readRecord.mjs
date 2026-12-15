// Reads the record of an execution from <folder>/execution.json.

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
 * Reads and parses `<folder>/execution.json`; a read failure, broken JSON or an invalid shape throws ExecutionError with the path.
 * @param {string} folder
 * @returns {Promise<import("./executionRecord.mjs").ExecutionRecord>}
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

  if (!isObject(record) || !filledText(record.id) || !Array.isArray(record.parts)) {
    throw new ExecutionError(`${filePath}: invalid execution record`);
  }

  validateParts(record.parts, filePath);

  return record;
}

function validateParts(parts, filePath) {
  const seenIds = new Set();
  for (let index = 0; index < parts.length; index++) {
    const part = parts[index];
    const where = `parts[${index}]`;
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
    if (typeof part.role !== "string" || !roleExists(part.role)) {
      throw new ExecutionError(`${filePath}: ${where}.role invalid (${JSON.stringify(part.role)})`);
    }
    if (!stateExists(part.state)) {
      throw new ExecutionError(`${filePath}: ${where}.state invalid (${JSON.stringify(part.state)})`);
    }
  }
}
