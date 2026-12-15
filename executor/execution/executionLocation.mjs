// Where an execution lives: <executionsFolder>/<id>. Pure function; refuses an id outside the id format.
import path from "node:path";
import { ExecutionError } from "./executionError.mjs";
import { ID_FORMAT } from "./executionIdFormat.mjs";

/**
 * @param {string} executionsFolder
 * @param {string} id
 */
export function executionLocation(executionsFolder, id) {
  if (typeof id !== "string" || !ID_FORMAT.test(id)) {
    throw new ExecutionError(`invalid id (${JSON.stringify(id)}): use lowercase letters, digits and hyphens`);
  }
  return path.join(executionsFolder, id);
}
