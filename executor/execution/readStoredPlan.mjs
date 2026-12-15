// The plan.json the execution stored, validated and checked against the record (ids, roles, objective and check).
import { access } from "node:fs/promises";
import path from "node:path";
import { readPlan } from "../plan/readPlan.mjs";
import { ExecutionError } from "./executionError.mjs";
import { PLAN_FILE } from "./writePlan.mjs";

/**
 * @param {string} executionFolder
 * @param {import("./executionRecord.mjs").RegistroDaExecucao} registro
 * @returns {Promise<{ plano: import("../plan/validatePlan.mjs").Plano, ondas: string[][] }>}
 * @throws {ExecutionError} no plan.json, an invalid plan, or one that does not match the record
 */
export async function readStoredPlan(executionFolder, registro) {
  const filePath = path.join(executionFolder, PLAN_FILE);
  try {
    await access(filePath);
  } catch (error) {
    throw new ExecutionError(`execution ${registro.id} has no ${PLAN_FILE} (${filePath}): without the plan it ran, it cannot be resumed`, { cause: error });
  }
  const { plano, valido, erros, ondas } = await readPlan(filePath);
  if (!valido) throw new ExecutionError(`the stored plan of execution ${registro.id} is invalid: ${erros.join("; ")}`);
  const differences = differencesFromRecord(plano, registro);
  if (differences.length > 0) throw new ExecutionError(`the stored plan does not match the record of execution ${registro.id}: ${differences.join("; ")}`);
  return { plano, ondas };
}

function differencesFromRecord(plano, registro) {
  const recordRoles = new Map(registro.partes.map((parte) => [parte.id, parte.papel]));
  const differences = [];
  if (plano.objetivo !== registro.objetivo) differences.push("the objective is different");
  if (plano.check !== registro.check) differences.push("the check is different");
  for (const parte of plano.partes) {
    if (!recordRoles.has(parte.id)) differences.push(`${parte.id} is only in the plan`);
    else if (recordRoles.get(parte.id) !== parte.papel) differences.push(`${parte.id} has role ${parte.papel} in the plan and ${recordRoles.get(parte.id)} in the record`);
  }
  for (const parte of registro.partes) {
    if (!plano.partes.some((item) => item.id === parte.id)) differences.push(`${parte.id} is only in the record`);
  }
  return differences;
}
