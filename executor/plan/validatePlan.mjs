// Checks an execution plan against the agent-flow rules of CLAUDE.md and returns all errors at once.
// Pure function: receives the plan already read from the JSON.

import { invalidPathReason, pathsOverlap } from "./partPath.mjs";
import { findCycle, antecessores, canRunTogether, planWaves } from "./planDependencies.mjs";
import { ROLES, roleExists } from "./roles.mjs";

export const CURRENT_FORMAT = 1;
/** "The task stays short, up to ~15 lines." */
export const MAX_TASK_LINES = 15;
/** "At most 3 starting paths." */
export const MAX_START_PATHS = 3;

const PLAN_FIELDS = ["formato", "objetivo", "check", "partes"];
const PART_FIELDS = ["id", "papel", "tarefa", "pronto", "arquivos", "partida", "dependeDe", "revisar"];
const ID_FORMAT = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * @typedef {{
 *   id: string, papel: string, tarefa: string, pronto: string,
 *   arquivos?: string[], partida?: string[], dependeDe?: string[], revisar?: boolean
 * }} Parte
 * @typedef {{ formato: number, objetivo: string, check: string, partes: Parte[] }} Plano
 */

/**
 * @param {unknown} plan
 * @returns {{ valido: true, erros: [], ondas: string[][] } | { valido: false, erros: string[], ondas: null }}
 */
export function validatePlan(plan) {
  const errors = [];

  if (!isObject(plan)) return invalid(["the plan must be a JSON object"]);

  errors.push(...unknownFields(plan, PLAN_FIELDS, "plan"));
  if (plan.formato !== CURRENT_FORMAT) {
    errors.push(`plan.formato: expected ${CURRENT_FORMAT}, got ${JSON.stringify(plan.formato)}`);
  }
  if (!hasText(plan.objetivo)) errors.push("plan.objetivo: write the goal of the delivery");
  if (!hasText(plan.check)) errors.push("plan.check: state the project's check command (what CI would run)");

  if (!Array.isArray(plan.partes) || plan.partes.length === 0) {
    errors.push("plan.partes: the plan needs at least one part");
    return invalid(errors);
  }

  plan.partes.forEach((part, index) => errors.push(...partErrors(part, index)));
  errors.push(...repeatedIds(plan.partes));
  if (errors.length > 0) return invalid(errors);

  // From here on, every part has a valid shape and a unique id.
  const parts = plan.partes.map((part) => ({ ...part, dependeDe: part.dependeDe ?? [], arquivos: part.arquivos ?? [] }));
  errors.push(...missingDependencies(parts));
  if (errors.length > 0) return invalid(errors);

  const cycle = findCycle(parts);
  if (cycle) return invalid([`dependeDe forms a cycle: ${cycle.join(" → ")}`]);

  errors.push(...filesSplitAcrossParallelParts(parts));
  if (errors.length > 0) return invalid(errors);

  return { valido: true, erros: [], ondas: planWaves(parts) };
}

function partErrors(part, index) {
  const where = `partes[${index}]`;
  if (!isObject(part)) return [`${where}: each part must be an object`];

  const name = typeof part.id === "string" ? `part "${part.id}"` : where;
  const errors = unknownFields(part, PART_FIELDS, name);

  if (typeof part.id !== "string" || !ID_FORMAT.test(part.id)) {
    errors.push(`${where}.id: use lowercase letters, numbers and hyphens (e.g. "order-domain")`);
  }

  if (!roleExists(part.papel)) {
    errors.push(`${name}.papel: ${JSON.stringify(part.papel)} does not exist; use ${Object.keys(ROLES).join(", ")}`);
  }

  if (!hasText(part.tarefa)) {
    errors.push(`${name}.tarefa: write the task`);
  } else {
    const lines = part.tarefa.trim().split(/\r?\n/).length;
    if (lines > MAX_TASK_LINES) {
      errors.push(`${name}.tarefa: ${lines} lines; the task goes up to ${MAX_TASK_LINES}, and the agent finds the rest in the code`);
    }
  }

  if (!hasText(part.pronto)) errors.push(`${name}.pronto: state the done criterion`);

  errors.push(...pathListErrors(part.arquivos, `${name}.arquivos`));
  errors.push(...pathListErrors(part.partida, `${name}.partida`));
  if (Array.isArray(part.partida) && part.partida.length > MAX_START_PATHS) {
    errors.push(`${name}.partida: ${part.partida.length} paths; at most ${MAX_START_PATHS}`);
  }

  if (part.dependeDe !== undefined && (!Array.isArray(part.dependeDe) || part.dependeDe.some((id) => typeof id !== "string"))) {
    errors.push(`${name}.dependeDe: a list of part ids`);
  } else if (part.dependeDe?.includes(part.id)) {
    errors.push(`${name}.dependeDe: a part cannot depend on itself`);
  }

  if (part.revisar !== undefined && typeof part.revisar !== "boolean") {
    errors.push(`${name}.revisar: true or false`);
  }

  if (roleExists(part.papel)) errors.push(...roleErrors(part, name));
  return errors;
}

/** Whoever writes declares the files that are theirs; whoever only reads declares no file and does not go through review. */
function roleErrors(part, name) {
  const role = ROLES[part.papel];
  if (part.arquivos !== undefined && !Array.isArray(part.arquivos)) return []; // the shape was already reported
  const fileCount = part.arquivos?.length ?? 0;
  if (role.escreve) {
    const errors = [];
    if (fileCount === 0) {
      errors.push(`${name}.arquivos: the role "${part.papel}" writes; list the files or folders that belong to this part`);
    }
    if (role.revisaoObrigatoria && part.revisar !== true) {
      errors.push(`${name}.revisar: in the role "${part.papel}" an error loses data; the diff goes through the reviewer (revisar: true)`);
    }
    return errors;
  }
  const errors = [];
  if (fileCount > 0) errors.push(`${name}.arquivos: the role "${part.papel}" only reads; remove the files`);
  if (part.revisar === true) errors.push(`${name}.revisar: the role "${part.papel}" only reads; there is no diff to review`);
  return errors;
}

function pathListErrors(list, where) {
  if (list === undefined) return [];
  if (!Array.isArray(list)) return [`${where}: a list of paths`];
  return list.flatMap((filePath, index) => {
    const reason = invalidPathReason(filePath);
    return reason ? [`${where}[${index}]: ${JSON.stringify(filePath)}: ${reason}`] : [];
  });
}

function repeatedIds(parts) {
  const seen = new Set();
  const repeated = new Set();
  for (const part of parts) {
    if (typeof part?.id !== "string") continue;
    if (seen.has(part.id)) repeated.add(part.id);
    seen.add(part.id);
  }
  return [...repeated].map((id) => `part "${id}": repeated id`);
}

function missingDependencies(parts) {
  const ids = new Set(parts.map((part) => part.id));
  return parts.flatMap((part) =>
    part.dependeDe.filter((id) => !ids.has(id)).map((id) => `part "${part.id}".dependeDe: part "${id}" does not exist`),
  );
}

/** "Parallel parts never touch the same files": this holds for any two that can run together, not only within the same wave. */
function filesSplitAcrossParallelParts(parts) {
  const ancestors = antecessores(parts);
  const errors = [];
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const [a, b] = [parts[i], parts[j]];
      if (!canRunTogether(a.id, b.id, ancestors)) continue;
      const shared = a.arquivos.find((x) => b.arquivos.some((y) => pathsOverlap(x, y)));
      if (shared) {
        errors.push(
          `parts "${a.id}" and "${b.id}" can run together and both touch ${JSON.stringify(shared)}; ` +
            `split the files or put one in the other's dependeDe`,
        );
      }
    }
  }
  return errors;
}

function unknownFields(object, known, where) {
  return Object.keys(object)
    .filter((field) => !known.includes(field))
    .map((field) => `${where}.${field}: unknown field; the fields are ${known.join(", ")}`);
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasText(value) {
  return typeof value === "string" && value.trim() !== "";
}

function invalid(errors) {
  return { valido: false, erros: errors, ondas: null };
}
