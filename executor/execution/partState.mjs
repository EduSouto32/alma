// States of a part in the execution and the transitions allowed between them. Pure function.

import { ExecutionError } from "./executionError.mjs";

/**
 * @typedef {"pending" | "running" | "done" | "failed" | "awaiting-review" | "blocked"} PartState
 */

/** @type {Readonly<Record<PartState, readonly PartState[]>>} */
export const STATE_TRANSITIONS = Object.freeze({
  pending: Object.freeze(["running", "blocked"]),
  running: Object.freeze(["done", "failed", "awaiting-review", "blocked"]),
  done: Object.freeze([]),
  // failed → pending: the owner orders a resume. failed → done: the merge happened, but the record did not manage to save it.
  failed: Object.freeze(["running", "pending", "done"]),
  // awaiting-review → pending: the owner orders the part redone from scratch in a new attempt.
  "awaiting-review": Object.freeze(["done", "running", "failed", "pending"]),
  blocked: Object.freeze(["pending", "running"]),
});

/** @type {readonly PartState[]} */
export const PART_STATES = Object.freeze(Object.keys(STATE_TRANSITIONS));

/**
 * Tells whether the value is a known state of a part of the execution.
 * @param {unknown} state
 * @returns {state is PartState}
 */
export function stateExists(state) {
  return typeof state === "string" && Object.hasOwn(STATE_TRANSITIONS, state);
}

/**
 * Applies the state transition of a part; throws ExecutionError with both states when invalid.
 * @param {PartState} current
 * @param {PartState} next
 * @returns {PartState}
 */
export function transitionState(current, next) {
  const allowed = stateExists(current) ? STATE_TRANSITIONS[current] : null;
  if (!allowed || !allowed.includes(next)) {
    throw new ExecutionError(`invalid state transition: ${JSON.stringify(current)} → ${JSON.stringify(next)}`);
  }
  return next;
}
