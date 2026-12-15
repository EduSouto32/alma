// The plan.json the execution stored, validated and checked against the record (ids, roles, objective and check).
import { access } from "node:fs/promises";
import path from "node:path";
import { readPlan } from "../plan/readPlan.mjs";
import { ExecutionError } from "./executionError.mjs";
import { PLAN_FILE } from "./writePlan.mjs";

/**
 * @param {string} executionFolder
 * @param {import("./executionRecord.mjs").ExecutionRecord} record
 * @returns {Promise<{ plan: import("../plan/validatePlan.mjs").Plan, waves: string[][] }>}
 * @throws {ExecutionError} no plan.json, an invalid plan, or one that does not match the record
 */
export async function readStoredPlan(executionFolder, record) {
  const filePath = path.join(executionFolder, PLAN_FILE);
  try {
    await access(filePath);
  } catch (error) {
    throw new ExecutionError(`execution ${record.id} has no ${PLAN_FILE} (${filePath}): without the plan it ran, it cannot be resumed`, { cause: error });
  }
  const { plan, valid, errors, waves } = await readPlan(filePath);
  if (!valid) throw new ExecutionError(`the stored plan of execution ${record.id} is invalid: ${errors.join("; ")}`);
  const differences = differencesFromRecord(plan, record);
  if (differences.length > 0) throw new ExecutionError(`the stored plan does not match the record of execution ${record.id}: ${differences.join("; ")}`);
  return { plan, waves };
}

function differencesFromRecord(plan, record) {
  const recordRoles = new Map(record.parts.map((part) => [part.id, part.role]));
  const differences = [];
  if (plan.objective !== record.objective) differences.push("the objective is different");
  if (plan.check !== record.check) differences.push("the check is different");
  for (const part of plan.parts) {
    if (!recordRoles.has(part.id)) differences.push(`${part.id} is only in the plan`);
    else if (recordRoles.get(part.id) !== part.role) differences.push(`${part.id} has role ${part.role} in the plan and ${recordRoles.get(part.id)} in the record`);
  }
  for (const part of record.parts) {
    if (!plan.parts.some((item) => item.id === part.id)) differences.push(`${part.id} is only in the record`);
  }
  return differences;
}
