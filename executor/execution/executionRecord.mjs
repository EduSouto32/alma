// Creates the initial record of an execution from the plan and applies state transitions in a pure way.

import { validatePlan } from "../plan/validatePlan.mjs";
import { ExecutionError } from "./executionError.mjs";
import { transitionState } from "./partState.mjs";
import { ID_FORMAT } from "./executionIdFormat.mjs";

export const RECORD_FILE = "execucao.json";

/**
 * @typedef {import("./partState.mjs").EstadoDaParte} EstadoDaParte
 * @typedef {import("../plan/validatePlan.mjs").Plano} Plano
 * @typedef {{
 *   estado: EstadoDaParte,
 *   inicio: string,
 *   fim: string | null,
 *   resumo: string | null,
 *   log: string | null,
 *   worktree: WorktreeDaParte | null,
 *   sha: string | null,
 *   executor: string | null,
 *   motivoDaTroca: string | null,
 * }} TentativaAnterior
 * @typedef {{ pasta: string, branch: string, base: string, tentativa: number }} WorktreeDaParte
 * @typedef {{
 *   id: string,
 *   papel: string,
 *   estado: EstadoDaParte,
 *   tentativas: number,
 *   inicio: string | null,
 *   fim: string | null,
 *   atualizadoEm: string | null,
 *   resumo: string | null,
 *   log: string | null,
 *   worktree: WorktreeDaParte | null,
 *   sha: string | null,
 *   executor: string | null,
 *   motivoDaTroca: string | null,
 *   historico: TentativaAnterior[],
 * }} RegistroDaParte
 * @typedef {{
 *   id: string,
 *   objetivo: string,
 *   check: string,
 *   base: string,
 *   seguirNoLimite: boolean,
 *   inicio: string,
 *   partes: RegistroDaParte[],
 * }} RegistroDaExecucao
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
 * Builds the initial record of an execution from the plan, with all parts in "pendente".
 * @param {{ id: string, plano: Plano, base: string, seguirNoLimite?: boolean, inicio: Date | string }} entrada
 * @returns {RegistroDaExecucao}
 */
export function createExecutionRecord({ id, plano, base, seguirNoLimite = false, inicio }) {
  if (typeof id !== "string" || !ID_FORMAT.test(id)) {
    throw new ExecutionError(`invalid id (${JSON.stringify(id)}): use lowercase letters, digits and hyphens`);
  }
  const planValidation = validatePlan(plano);
  if (!planValidation.valido) {
    throw new ExecutionError(`invalid plan: ${planValidation.erros.join("; ")}`);
  }
  if (!filledText(base)) {
    throw new ExecutionError("invalid base: provide the branch, tag or commit to base on");
  }
  if (typeof seguirNoLimite !== "boolean") {
    throw new ExecutionError(`invalid seguirNoLimite: expected a boolean, got ${JSON.stringify(seguirNoLimite)}`);
  }

  const normalizedStart = normalizeInstant(inicio, "inicio");
  const partes = plano.partes.map((parte) => ({
    id: parte.id,
    papel: parte.papel,
    estado: "pendente",
    tentativas: 0,
    inicio: null,
    fim: null,
    atualizadoEm: null,
    resumo: null,
    log: null,
    worktree: null,
    sha: null,
    executor: null,
    motivoDaTroca: null,
    historico: [],
  }));

  return {
    id,
    objetivo: plano.objetivo,
    check: plano.check,
    base,
    seguirNoLimite,
    inicio: normalizedStart,
    partes,
  };
}

/**
 * Applies a state change to one part and returns a new record, without altering the original.
 * @param {RegistroDaExecucao} registro
 * @param {{ parte: string, estado: EstadoDaParte, instante: Date | string, resumo?: string | null, log?: string | null, worktree?: WorktreeDaParte | null, sha?: string | null, executor?: string | null, motivoDaTroca?: string | null }} mudanca
 *   worktree and sha, when omitted, stay as they were; when the attempt restarts (running or pending) they go to the history and start zeroed.
 *   executor (who ran the attempt) and motivoDaTroca (null if there was no switch) only enter when the part goes to "rodando" and
 *   follow the attempt into the history.
 *   An old record without these fields is read as null.
 * @returns {RegistroDaExecucao}
 */
export function updatePartState(registro, { parte, estado, instante, resumo, log, worktree, sha, executor, motivoDaTroca }) {
  if (typeof registro !== "object" || registro === null || !Array.isArray(registro.partes)) {
    throw new ExecutionError("invalid record: provide the execution record");
  }
  const index = registro.partes.findIndex((item) => item.id === parte);
  if (index === -1) {
    throw new ExecutionError(`part ${JSON.stringify(parte)} does not exist in execution ${JSON.stringify(registro.id)}`);
  }

  const current = registro.partes[index];
  const nextState = transitionState(current.estado, estado);
  const normalizedInstant = normalizeInstant(instante, "instante");

  if (resumo !== undefined && resumo !== null && typeof resumo !== "string") {
    throw new ExecutionError(`invalid summary for part ${JSON.stringify(parte)}: expected text or null`);
  }
  if (log !== undefined && log !== null && !filledText(log)) {
    throw new ExecutionError(`invalid log for part ${JSON.stringify(parte)}: provide a filled path or null`);
  }

  const historico = cloneHistory(current.historico);
  const enteringRunning = nextState === "rodando";
  const returningToPending = nextState === "pendente";
  const restartingAttempt = enteringRunning || returningToPending;

  for (const [field, value] of Object.entries({ executor, motivoDaTroca })) {
    if (value === undefined || value === null) continue;
    if (!enteringRunning) {
      throw new ExecutionError(`${field} invalid for part ${JSON.stringify(parte)}: only applies when the part goes to "rodando"`);
    }
    if (!filledText(value)) {
      throw new ExecutionError(`${field} invalid for part ${JSON.stringify(parte)}: provide filled text or null`);
    }
  }

  if (restartingAttempt && current.inicio !== null) {
    historico.push({
      estado: current.estado,
      inicio: current.inicio,
      fim: current.fim,
      resumo: current.resumo,
      log: current.log,
      worktree: current.worktree ?? null,
      sha: current.sha ?? null,
      executor: current.executor ?? null,
      motivoDaTroca: current.motivoDaTroca ?? null,
    });
  }

  const currentAttempts = current.tentativas ?? 0;
  const updated = {
    ...current,
    estado: nextState,
    tentativas: enteringRunning ? currentAttempts + 1 : currentAttempts,
    inicio: enteringRunning ? normalizedInstant : returningToPending ? null : current.inicio,
    fim: restartingAttempt ? null : current.inicio !== null ? normalizedInstant : null,
    atualizadoEm: normalizedInstant,
    resumo: restartingAttempt ? (resumo ?? null) : (resumo !== undefined ? resumo : current.resumo),
    log: restartingAttempt ? (log ?? null) : (log !== undefined ? log : current.log),
    worktree: restartingAttempt ? (worktree ?? null) : (worktree !== undefined ? worktree : (current.worktree ?? null)),
    sha: restartingAttempt ? (sha ?? null) : (sha !== undefined ? sha : (current.sha ?? null)),
    executor: restartingAttempt ? (executor ?? null) : (current.executor ?? null),
    motivoDaTroca: restartingAttempt ? (motivoDaTroca ?? null) : (current.motivoDaTroca ?? null),
    historico,
  };

  return {
    ...registro,
    partes: registro.partes.map((item, i) => (i === index ? updated : { ...item, historico: cloneHistory(item.historico) })),
  };
}

/**
 * Records the reason a part stays pending (quota, postponed dependency). It is not a transition: the state
 * stays "pendente", the attempt does not count and the summary is cleared when the part starts running.
 * @param {RegistroDaExecucao} registro
 * @param {{ parte: string, motivo: string, instante: Date | string }} espera
 * @returns {RegistroDaExecucao}
 */
export function noteWaitingPart(registro, { parte, motivo, instante }) {
  const index = registro.partes.findIndex((item) => item.id === parte);
  if (index === -1) {
    throw new ExecutionError(`part ${JSON.stringify(parte)} does not exist in execution ${JSON.stringify(registro.id)}`);
  }
  if (registro.partes[index].estado !== "pendente") {
    throw new ExecutionError(`only a pending part can wait: part ${JSON.stringify(parte)} is ${JSON.stringify(registro.partes[index].estado)}`);
  }
  if (!filledText(motivo)) throw new ExecutionError(`invalid wait reason for part ${JSON.stringify(parte)}: provide text`);
  const updatedAt = normalizeInstant(instante, "instante");
  return {
    ...registro,
    partes: registro.partes.map((item, i) => (i === index ? { ...item, resumo: motivo, atualizadoEm: updatedAt } : item)),
  };
}
