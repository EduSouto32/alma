// States of a part in the execution and the transitions allowed between them. Pure function.

import { ExecutionError } from "./executionError.mjs";

/**
 * @typedef {"pendente" | "rodando" | "pronta" | "falhou" | "aguardando-revisao" | "bloqueada"} EstadoDaParte
 */

/** @type {Readonly<Record<EstadoDaParte, readonly EstadoDaParte[]>>} */
export const STATE_TRANSITIONS = Object.freeze({
  pendente: Object.freeze(["rodando", "bloqueada"]),
  rodando: Object.freeze(["pronta", "falhou", "aguardando-revisao", "bloqueada"]),
  pronta: Object.freeze([]),
  // falhou → pendente: the owner orders a resume. falhou → pronta: the merge happened, but the record did not manage to save it.
  falhou: Object.freeze(["rodando", "pendente", "pronta"]),
  // aguardando-revisao → pendente: the owner orders the part redone from scratch in a new attempt.
  "aguardando-revisao": Object.freeze(["pronta", "rodando", "falhou", "pendente"]),
  bloqueada: Object.freeze(["pendente", "rodando"]),
});

/** @type {readonly EstadoDaParte[]} */
export const PART_STATES = Object.freeze(Object.keys(STATE_TRANSITIONS));

/**
 * Tells whether the value is a known state of a part of the execution.
 * @param {unknown} state
 * @returns {state is EstadoDaParte}
 */
export function stateExists(state) {
  return typeof state === "string" && Object.hasOwn(STATE_TRANSITIONS, state);
}

/**
 * Applies the state transition of a part; throws ExecutionError with both states when invalid.
 * @param {EstadoDaParte} current
 * @param {EstadoDaParte} next
 * @returns {EstadoDaParte}
 */
export function transitionState(current, next) {
  const allowed = stateExists(current) ? STATE_TRANSITIONS[current] : null;
  if (!allowed || !allowed.includes(next)) {
    throw new ExecutionError(`invalid state transition: ${JSON.stringify(current)} → ${JSON.stringify(next)}`);
  }
  return next;
}
