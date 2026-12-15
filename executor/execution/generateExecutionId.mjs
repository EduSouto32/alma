// Generates the id of an execution in the format YYYYMMDD-HHMMSS-xxxx (UTC), receiving the date and the randomness source as parameters.

import { randomInt } from "node:crypto";
import { ExecutionError } from "./executionError.mjs";

const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";
const SUFFIX_LENGTH = 4;

/** @param {number} value  @param {number} digits */
function pad(value, digits) {
  return String(value).padStart(digits, "0");
}

/**
 * Builds the id in the format `YYYYMMDD-HHMMSS-xxxx` (in UTC, matching `^[a-z0-9]+(-[a-z0-9]+)*$`).
 * @param {Date} date instant of the execution (no global clock)
 * @param {(limit: number) => number} [random] returns an integer in `[0, limit)` (default: `crypto.randomInt`)
 * @returns {string}
 */
export function generateExecutionId(date, random = randomInt) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new ExecutionError(`invalid date to generate the execution id: ${JSON.stringify(date)}`);
  }
  const year = date.getUTCFullYear();
  if (year < 0 || year > 9999) {
    throw new ExecutionError(`year outside the range 0000..9999 to generate the execution id: ${year}`);
  }
  if (typeof random !== "function") {
    throw new ExecutionError("invalid random source: provide a function that returns an integer in [0, limit)");
  }

  const day = `${pad(year, 4)}${pad(date.getUTCMonth() + 1, 2)}${pad(date.getUTCDate(), 2)}`;
  const time = `${pad(date.getUTCHours(), 2)}${pad(date.getUTCMinutes(), 2)}${pad(date.getUTCSeconds(), 2)}`;

  let suffix = "";
  for (let i = 0; i < SUFFIX_LENGTH; i++) {
    const index = random(ALPHABET.length);
    if (!Number.isInteger(index) || index < 0 || index >= ALPHABET.length) {
      throw new ExecutionError(`random source returned an index outside 0..${ALPHABET.length - 1}: ${JSON.stringify(index)}`);
    }
    suffix += ALPHABET[index];
  }

  return `${day}-${time}-${suffix}`;
}
