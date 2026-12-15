// Creates the initial record of an execution from the plan and applies state transitions in a pure way.

import { validatePlan } from "../plan/validatePlan.mjs";
import { ExecutionError } from "./executionError.mjs";
import { transitionState } from "./partState.mjs";
import { ID_FORMAT } from "./executionIdFormat.mjs";

export const RECORD_FILE = "execution.json";

/**
 * @typedef {import("./partState.mjs").PartState} PartState
 * @typedef {import("../plan/validatePlan.mjs").Plan} Plan
 * @typedef {{
 *   state: PartState,
 *   start: string,
 *   end: string | null,
 *   summary: string | null,
 *   log: string | null,
 *   worktree: PartWorktree | null,
 *   sha: string | null,
 *   executor: string | null,
 *   switchReason: string | null,
 * }} PreviousAttempt
 * @typedef {{ folder: string, branch: string, base: string, attempt: number }} PartWorktree
 * @typedef {{
 *   id: string,
 *   role: string,
 *   state: PartState,
 *   attempts: number,
 *   start: string | null,
 *   end: string | null,
 *   updatedAt: string | null,
 *   summary: string | null,
 *   log: string | null,
 *   worktree: PartWorktree | null,
 *   sha: string | null,
 *   executor: string | null,
 *   switchReason: string | null,
 *   history: PreviousAttempt[],
 * }} PartRecord
 * @typedef {{
 *   id: string,
 *   objective: string,
 *   check: string,
 *   base: string,
 *   ignoreLimit: boolean,
 *   start: string,
 *   parts: PartRecord[],
 * }} ExecutionRecord
 */

function filledText(value) {
  return typeof value === "string" && value.trim() !== "";
}

/** @param {Date | string} value  @param {string} field */
function normalizeInstant(value, field) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new ExecutionError(`${field} invalid: invalid date`);
    return value.toISOString();
  }
  if (filledText(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  throw new ExecutionError(`${field} invalid: provide a Date or a valid ISO text (${JSON.stringify(value)})`);
}

function cloneHistory(history) {
  return Array.isArray(history) ? history.map((entry) => ({ ...entry })) : [];
}

/**
 * Builds the initial record of an execution from the plan, with all parts in "pending".
 * @param {{ id: string, plan: Plan, base: string, ignoreLimit?: boolean, start: Date | string }} input
 * @returns {ExecutionRecord}
 */
export function createExecutionRecord({ id, plan, base, ignoreLimit = false, start }) {
  if (typeof id !== "string" || !ID_FORMAT.test(id)) {
    throw new ExecutionError(`invalid id (${JSON.stringify(id)}): use lowercase letters, digits and hyphens`);
  }
  const planValidation = validatePlan(plan);
  if (!planValidation.valid) {
    throw new ExecutionError(`invalid plan: ${planValidation.errors.join("; ")}`);
  }
  if (!filledText(base)) {
    throw new ExecutionError("invalid base: provide the branch, tag or commit to base on");
  }
  if (typeof ignoreLimit !== "boolean") {
    throw new ExecutionError(`invalid ignoreLimit: expected a boolean, got ${JSON.stringify(ignoreLimit)}`);
  }

  const normalizedStart = normalizeInstant(start, "start");
  const parts = plan.parts.map((part) => ({
    id: part.id,
    role: part.role,
    state: "pending",
    attempts: 0,
    start: null,
    end: null,
    updatedAt: null,
    summary: null,
    log: null,
    worktree: null,
    sha: null,
    executor: null,
    switchReason: null,
    history: [],
  }));

  return {
    id,
    objective: plan.objective,
    check: plan.check,
    base,
    ignoreLimit,
    start: normalizedStart,
    parts,
  };
}

/**
 * Applies a state change to one part and returns a new record, without altering the original.
 * @param {ExecutionRecord} record
 * @param {{ part: string, state: PartState, instant: Date | string, summary?: string | null, log?: string | null, worktree?: PartWorktree | null, sha?: string | null, executor?: string | null, switchReason?: string | null }} change
 *   worktree and sha, when omitted, stay as they were; when the attempt restarts (running or pending) they go to the history and start zeroed.
 *   executor (who ran the attempt) and switchReason (null if there was no switch) only enter when the part goes to "running" and
 *   follow the attempt into the history.
 *   An old record without these fields is read as null.
 * @returns {ExecutionRecord}
 */
export function updatePartState(record, { part, state, instant, summary, log, worktree, sha, executor, switchReason }) {
  if (typeof record !== "object" || record === null || !Array.isArray(record.parts)) {
    throw new ExecutionError("invalid record: provide the execution record");
  }
  const index = record.parts.findIndex((item) => item.id === part);
  if (index === -1) {
    throw new ExecutionError(`part ${JSON.stringify(part)} does not exist in execution ${JSON.stringify(record.id)}`);
  }

  const current = record.parts[index];
  const nextState = transitionState(current.state, state);
  const normalizedInstant = normalizeInstant(instant, "instant");

  if (summary !== undefined && summary !== null && typeof summary !== "string") {
    throw new ExecutionError(`invalid summary for part ${JSON.stringify(part)}: expected text or null`);
  }
  if (log !== undefined && log !== null && !filledText(log)) {
    throw new ExecutionError(`invalid log for part ${JSON.stringify(part)}: provide a filled path or null`);
  }

  const history = cloneHistory(current.history);
  const enteringRunning = nextState === "running";
  const returningToPending = nextState === "pending";
  const restartingAttempt = enteringRunning || returningToPending;

  for (const [field, value] of Object.entries({ executor, switchReason })) {
    if (value === undefined || value === null) continue;
    if (!enteringRunning) {
      throw new ExecutionError(`${field} invalid for part ${JSON.stringify(part)}: only applies when the part goes to "running"`);
    }
    if (!filledText(value)) {
      throw new ExecutionError(`${field} invalid for part ${JSON.stringify(part)}: provide filled text or null`);
    }
  }

  if (restartingAttempt && current.start !== null) {
    history.push({
      state: current.state,
      start: current.start,
      end: current.end,
      summary: current.summary,
      log: current.log,
      worktree: current.worktree ?? null,
      sha: current.sha ?? null,
      executor: current.executor ?? null,
      switchReason: current.switchReason ?? null,
    });
  }

  const currentAttempts = current.attempts ?? 0;
  const updated = {
    ...current,
    state: nextState,
    attempts: enteringRunning ? currentAttempts + 1 : currentAttempts,
    start: enteringRunning ? normalizedInstant : returningToPending ? null : current.start,
    end: restartingAttempt ? null : current.start !== null ? normalizedInstant : null,
    updatedAt: normalizedInstant,
    summary: restartingAttempt ? (summary ?? null) : (summary !== undefined ? summary : current.summary),
    log: restartingAttempt ? (log ?? null) : (log !== undefined ? log : current.log),
    worktree: restartingAttempt ? (worktree ?? null) : (worktree !== undefined ? worktree : (current.worktree ?? null)),
    sha: restartingAttempt ? (sha ?? null) : (sha !== undefined ? sha : (current.sha ?? null)),
    executor: restartingAttempt ? (executor ?? null) : (current.executor ?? null),
    switchReason: restartingAttempt ? (switchReason ?? null) : (current.switchReason ?? null),
    history,
  };

  return {
    ...record,
    parts: record.parts.map((item, i) => (i === index ? updated : { ...item, history: cloneHistory(item.history) })),
  };
}

/**
 * Records the reason a part stays pending (quota, postponed dependency). It is not a transition: the state
 * stays "pending", the attempt does not count and the summary is cleared when the part starts running.
 * @param {ExecutionRecord} record
 * @param {{ part: string, reason: string, instant: Date | string }} wait
 * @returns {ExecutionRecord}
 */
export function noteWaitingPart(record, { part, reason, instant }) {
  const index = record.parts.findIndex((item) => item.id === part);
  if (index === -1) {
    throw new ExecutionError(`part ${JSON.stringify(part)} does not exist in execution ${JSON.stringify(record.id)}`);
  }
  if (record.parts[index].state !== "pending") {
    throw new ExecutionError(`only a pending part can wait: part ${JSON.stringify(part)} is ${JSON.stringify(record.parts[index].state)}`);
  }
  if (!filledText(reason)) throw new ExecutionError(`invalid wait reason for part ${JSON.stringify(part)}: provide text`);
  const updatedAt = normalizeInstant(instant, "instant");
  return {
    ...record,
    parts: record.parts.map((item, i) => (i === index ? { ...item, summary: reason, updatedAt } : item)),
  };
}
