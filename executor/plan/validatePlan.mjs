// Checks an execution plan against the agent-flow rules of CLAUDE.md and returns all errors at once.
// Pure function: receives the plan already read from the JSON.

import { invalidPathReason, pathsOverlap } from "./partPath.mjs";
import { findCycle, predecessors, canRunTogether, planWaves } from "./planDependencies.mjs";
import { ROLES, roleExists } from "./roles.mjs";

export const CURRENT_FORMAT = 1;
/** "The task stays short, up to ~15 lines." */
export const MAX_TASK_LINES = 15;
/** "At most 3 starting paths." */
export const MAX_START_PATHS = 3;

const PLAN_FIELDS = ["format", "objective", "check", "parts"];
const PART_FIELDS = ["id", "role", "task", "done", "files", "startPaths", "dependsOn", "review"];
const ID_FORMAT = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * @typedef {{
 *   id: string, role: string, task: string, done: string,
 *   files?: string[], startPaths?: string[], dependsOn?: string[], review?: boolean
 * }} Part
 * @typedef {{ format: number, objective: string, check: string, parts: Part[] }} Plan
 */

/**
 * @param {unknown} plan
 * @returns {{ valid: true, errors: [], waves: string[][] } | { valid: false, errors: string[], waves: null }}
 */
export function validatePlan(plan) {
  const errors = [];

  if (!isObject(plan)) return invalid(["the plan must be a JSON object"]);

  errors.push(...unknownFields(plan, PLAN_FIELDS, "plan"));
  if (plan.format !== CURRENT_FORMAT) {
    errors.push(`plan.format: expected ${CURRENT_FORMAT}, got ${JSON.stringify(plan.format)}`);
  }
  if (!hasText(plan.objective)) errors.push("plan.objective: write the goal of the delivery");
  if (!hasText(plan.check)) errors.push("plan.check: state the project's check command (what CI would run)");

  if (!Array.isArray(plan.parts) || plan.parts.length === 0) {
    errors.push("plan.parts: the plan needs at least one part");
    return invalid(errors);
  }

  plan.parts.forEach((part, index) => errors.push(...partErrors(part, index)));
  errors.push(...repeatedIds(plan.parts));
  if (errors.length > 0) return invalid(errors);

  // From here on, every part has a valid shape and a unique id.
  const parts = plan.parts.map((part) => ({ ...part, dependsOn: part.dependsOn ?? [], files: part.files ?? [] }));
  errors.push(...missingDependencies(parts));
  if (errors.length > 0) return invalid(errors);

  const cycle = findCycle(parts);
  if (cycle) return invalid([`dependsOn forms a cycle: ${cycle.join(" → ")}`]);

  errors.push(...filesSplitAcrossParallelParts(parts));
  if (errors.length > 0) return invalid(errors);

  return { valid: true, errors: [], waves: planWaves(parts) };
}

function partErrors(part, index) {
  const where = `parts[${index}]`;
  if (!isObject(part)) return [`${where}: each part must be an object`];

  const name = typeof part.id === "string" ? `part "${part.id}"` : where;
  const errors = unknownFields(part, PART_FIELDS, name);

  if (typeof part.id !== "string" || !ID_FORMAT.test(part.id)) {
    errors.push(`${where}.id: use lowercase letters, numbers and hyphens (e.g. "order-domain")`);
  }

  if (!roleExists(part.role)) {
    errors.push(`${name}.role: ${JSON.stringify(part.role)} does not exist; use ${Object.keys(ROLES).join(", ")}`);
  }

  if (!hasText(part.task)) {
    errors.push(`${name}.task: write the task`);
  } else {
    const lines = part.task.trim().split(/\r?\n/).length;
    if (lines > MAX_TASK_LINES) {
      errors.push(`${name}.task: ${lines} lines; the task goes up to ${MAX_TASK_LINES}, and the agent finds the rest in the code`);
    }
  }

  if (!hasText(part.done)) errors.push(`${name}.done: state the done criterion`);

  errors.push(...pathListErrors(part.files, `${name}.files`));
  errors.push(...pathListErrors(part.startPaths, `${name}.startPaths`));
  if (Array.isArray(part.startPaths) && part.startPaths.length > MAX_START_PATHS) {
    errors.push(`${name}.startPaths: ${part.startPaths.length} paths; at most ${MAX_START_PATHS}`);
  }

  if (part.dependsOn !== undefined && (!Array.isArray(part.dependsOn) || part.dependsOn.some((id) => typeof id !== "string"))) {
    errors.push(`${name}.dependsOn: a list of part ids`);
  } else if (part.dependsOn?.includes(part.id)) {
    errors.push(`${name}.dependsOn: a part cannot depend on itself`);
  }

  if (part.review !== undefined && typeof part.review !== "boolean") {
    errors.push(`${name}.review: true or false`);
  }

  if (roleExists(part.role)) errors.push(...roleErrors(part, name));
  return errors;
}

/** Whoever writes declares the files that are theirs; whoever only reads declares no file and does not go through review. */
function roleErrors(part, name) {
  const role = ROLES[part.role];
  if (part.files !== undefined && !Array.isArray(part.files)) return []; // the shape was already reported
  const fileCount = part.files?.length ?? 0;
  if (role.writes) {
    const errors = [];
    if (fileCount === 0) {
      errors.push(`${name}.files: the role "${part.role}" writes; list the files or folders that belong to this part`);
    }
    if (role.reviewRequired && part.review !== true) {
      errors.push(`${name}.review: in the role "${part.role}" an error loses data; the diff goes through the reviewer (review: true)`);
    }
    return errors;
  }
  const errors = [];
  if (fileCount > 0) errors.push(`${name}.files: the role "${part.role}" only reads; remove the files`);
  if (part.review === true) errors.push(`${name}.review: the role "${part.role}" only reads; there is no diff to review`);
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
    part.dependsOn.filter((id) => !ids.has(id)).map((id) => `part "${part.id}".dependsOn: part "${id}" does not exist`),
  );
}

/** "Parallel parts never touch the same files": this holds for any two that can run together, not only within the same wave. */
function filesSplitAcrossParallelParts(parts) {
  const ancestors = predecessors(parts);
  const errors = [];
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const [a, b] = [parts[i], parts[j]];
      if (!canRunTogether(a.id, b.id, ancestors)) continue;
      const shared = a.files.find((x) => b.files.some((y) => pathsOverlap(x, y)));
      if (shared) {
        errors.push(
          `parts "${a.id}" and "${b.id}" can run together and both touch ${JSON.stringify(shared)}; ` +
            `split the files or put one in the other's dependsOn`,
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
  return { valid: false, errors, waves: null };
}
