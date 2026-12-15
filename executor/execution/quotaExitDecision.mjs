// Tira a decisão da saída de standards/quota.mjs (a linha "Decisão: <decisão> — ..."). Função pura.
import { ExecutionError } from "./executionError.mjs";

export const QUOTA_DECISIONS = Object.freeze(["normal", "gemini-no-limite", "claude-no-limite", "os-dois-no-limite"]);

/** @param {string} saida @returns {string} */
export function quotaExitDecision(saida) {
  const decisao = /^Decis.o: (\S+)/m.exec(saida)?.[1];
  if (!QUOTA_DECISIONS.includes(decisao)) {
    throw new ExecutionError(`a saída da cota não traz uma decisão conhecida: ${JSON.stringify(saida.slice(0, 200))}`);
  }
  return decisao;
}
