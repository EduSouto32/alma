// A situação final da execução e o código de saída do executar.mjs. Função pura.
// Parou pela cota só vale se o que não ficou pronto está pendente: falha, bloqueio ou revisão pendente é incompleta (código 1).
// Aguardando revisão entra nisso porque exige ação humana: rodar de novo depois que a cota voltar (código 3) não a resolveria.

export const CODE_ALL_DONE = 0;
export const CODE_FAILED_OR_BLOCKED = 1;
export const CODE_STOPPED_BY_QUOTA = 3;

/**
 * Interrupção e erro de infraestrutura valem mais que a cota: a execução não terminou o que podia.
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
