// Onde mora uma execução: <executionsFolder>/<id>. Função pura; recusa id fora da forma do id.
import path from "node:path";
import { ExecutionError } from "./executionError.mjs";
import { ID_FORMAT } from "./executionIdFormat.mjs";

/**
 * @param {string} executionsFolder
 * @param {string} id
 */
export function executionLocation(executionsFolder, id) {
  if (typeof id !== "string" || !ID_FORMAT.test(id)) {
    throw new ExecutionError(`id inválido (${JSON.stringify(id)}): use minúsculas, dígitos e hífens`);
  }
  return path.join(executionsFolder, id);
}
