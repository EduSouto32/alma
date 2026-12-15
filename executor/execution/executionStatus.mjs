// The final situation of the execution and the exit code of executar.mjs. Pure function.
// Stopping by quota only counts if what was not finished is pending: failure, block or pending review is incomplete (code 1).
// Awaiting review is in that group because it needs human action: running again after the quota returns (code 3) would not resolve it.

export const CODE_ALL_DONE = 0;
export const CODE_FAILED_OR_BLOCKED = 1;
export const CODE_STOPPED_BY_QUOTA = 3;

/**
 * Interruption and infrastructure error outweigh the quota: the execution did not finish what it could.
 * @param {{ paradaPelaCota: boolean, interrompida?: boolean, erroDeInfra?: boolean, estados: string[], checkFinal: { verde: boolean } | null }} dados
 * @returns {{ situacao: "concluida" | "incompleta" | "interrompida" | "parou-pela-cota", codigo: number }}
 */
export function executionStatus({ paradaPelaCota, interrompida = false, erroDeInfra = false, estados, checkFinal }) {
  if (interrompida) return { situacao: "interrompida", codigo: CODE_FAILED_OR_BLOCKED };
  if (erroDeInfra) return { situacao: "incompleta", codigo: CODE_FAILED_OR_BLOCKED };
  if (paradaPelaCota && estados.every((estado) => estado === "pronta" || estado === "pendente")) return { situacao: "parou-pela-cota", codigo: CODE_STOPPED_BY_QUOTA };
  if (estados.every((estado) => estado === "pronta") && checkFinal?.verde === true) {
    return { situacao: "concluida", codigo: CODE_ALL_DONE };
  }
  return { situacao: "incompleta", codigo: CODE_FAILED_OR_BLOCKED };
}
