// Who runs a part, by its role, by the quota and by who has an adapter. Pure function.
import { ROLES } from "../plan/roles.mjs";

/** opencode runs on a free model: it does not spend the quota of either AI. */
const AI_OF_EXECUTOR = Object.freeze({ gemini: "Gemini", opencode: null, implementer: "Claude", tester: "Claude" });
const AIS_AT_LIMIT = Object.freeze({
  "gemini-no-limite": ["Gemini"],
  "claude-no-limite": ["Claude"],
  "os-dois-no-limite": ["Gemini", "Claude"],
});

/**
 * @typedef {{ executor: string, motivoDaTroca: string | null }} Escolha
 * @param {object} entrada
 * @param {{ id: string, papel: string, revisar?: boolean }} entrada.parte
 * @param {{ id: string, papel: string }[]} entrada.partes all the plan's parts, in its order
 * @param {string | null} entrada.decisao the quota decision; null for those who stay at the limit
 * @param {string[]} entrada.disponiveis the executors with an adapter
 * @param {Escolha | null} entrada.gravado the choice recorded in the previous attempt
 * @returns {Escolha | { espera: string }}
 */
export function chooseExecutor({ parte, partes, decisao, disponiveis, gravado }) {
  const atLimit = AIS_AT_LIMIT[decisao] ?? [];
  // With both at the limit there is no one to drive or to check: wait for what would be free.
  if (atLimit.length === 2) return { espera: "Claude and Gemini are at the quota limit" };
  if (parte.revisar === true && atLimit.includes("Claude")) {
    return { espera: "Claude at the quota limit, and the part requires review" };
  }

  const role = ROLES[parte.papel];
  const hasSlack = (executor) => !atLimit.includes(AI_OF_EXECUTOR[executor]);
  const canRun = (executor) => hasSlack(executor) && disponiveis.includes(executor);

  // The recorded choice only counts if the role still admits it: the part may have changed role between attempts.
  if (gravado && [role.executor, role.reserva].includes(gravado.executor) && canRun(gravado.executor)) {
    return { executor: gravado.executor, motivoDaTroca: gravado.motivoDaTroca };
  }

  let executorOfTurn = executorOfTurnFor(parte, partes, role);
  let motivoDaTroca = null;
  if (executorOfTurn !== role.executor && !disponiveis.includes(executorOfTurn)) {
    motivoDaTroca = `${executorOfTurn} unavailable: the part stays with ${role.executor}`;
    executorOfTurn = role.executor;
  }

  if (hasSlack(executorOfTurn)) {
    if (disponiveis.includes(executorOfTurn)) return { executor: executorOfTurn, motivoDaTroca };
    return { espera: `${executorOfTurn} unavailable` };
  }

  const quotaMessage = `${AI_OF_EXECUTOR[executorOfTurn]} at the quota limit`;
  if (role.reserva === null) return { espera: `${quotaMessage}, and the role "${parte.papel}" does not switch executor` };
  if (!canRun(role.reserva)) return { espera: `${quotaMessage}, and the reserve ${role.reserva} is unavailable` };
  return { executor: role.reserva, motivoDaTroca: quotaMessage };
}

/** When split, the parts of the role alternate by their position in the plan: executor, reserve, executor... */
function executorOfTurnFor(parte, partes, role) {
  if (!role.divideComReserva) return role.executor;
  const position = partes.filter((other) => other.papel === parte.papel).findIndex((other) => other.id === parte.id);
  if (position === -1) throw new Error(`part "${parte.id}" is not in the plan`);
  return position % 2 === 0 ? role.executor : role.reserva;
}
