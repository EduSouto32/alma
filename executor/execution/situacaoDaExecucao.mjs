// A situação final da execução e o código de saída do executar.mjs. Função pura.
// Parou pela cota só vale se o que não ficou pronto está pendente: falha, bloqueio ou revisão pendente é incompleta (código 1).
// Aguardando revisão entra nisso porque exige ação humana: rodar de novo depois que a cota voltar (código 3) não a resolveria.

export const CODIGO_TUDO_PRONTO = 0;
export const CODIGO_FALHOU_OU_BLOQUEOU = 1;
export const CODIGO_PAROU_PELA_COTA = 3;

/**
 * Interrupção e erro de infraestrutura valem mais que a cota: a execução não terminou o que podia.
 * @param {{ paradaPelaCota: boolean, interrompida?: boolean, erroDeInfra?: boolean, estados: string[], checkFinal: { verde: boolean } | null }} dados
 * @returns {{ situacao: "concluida" | "incompleta" | "interrompida" | "parou-pela-cota", codigo: number }}
 */
export function situacaoDaExecucao({ paradaPelaCota, interrompida = false, erroDeInfra = false, estados, checkFinal }) {
  if (interrompida) return { situacao: "interrompida", codigo: CODIGO_FALHOU_OU_BLOQUEOU };
  if (erroDeInfra) return { situacao: "incompleta", codigo: CODIGO_FALHOU_OU_BLOQUEOU };
  if (paradaPelaCota && estados.every((estado) => estado === "pronta" || estado === "pendente")) return { situacao: "parou-pela-cota", codigo: CODIGO_PAROU_PELA_COTA };
  if (estados.every((estado) => estado === "pronta") && checkFinal?.verde === true) {
    return { situacao: "concluida", codigo: CODIGO_TUDO_PRONTO };
  }
  return { situacao: "incompleta", codigo: CODIGO_FALHOU_OU_BLOQUEOU };
}
