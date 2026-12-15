// Writes the start of the resume to the record: the resume entry, the reconciliation with git and the return to pending.
// It only runs inside the protected part of conductExecution: if a write fails, the execution still closes.
import { applyReconciliation } from "./reconcileWithIntegration.mjs";

/**
 * @param {{
 *   escritor: ReturnType<typeof import("./recordWriter.mjs").createRecordWriter>,
 *   registro: import("./executionRecord.mjs").RegistroDaExecucao, reconciliacao: Map<string, "pronta" | "falhou">,
 *   idsParaRefazer: string[], seguirNoLimite: boolean, inicio: Date
 * }} dados
 */
export async function prepareRecordForResume({ escritor, registro, reconciliacao, idsParaRefazer, seguirNoLimite, inicio }) {
  await escritor.acrescentar({
    retomadas: [...(registro.retomadas ?? []), {
      inicio: inicio.toISOString(), seguirNoLimite, refazer: idsParaRefazer,
      situacaoAnterior: registro.situacao ?? null, motivoAnterior: registro.motivo ?? null,
    }],
    situacao: null, motivo: null, fim: null, checkFinal: null,
  });
  await applyReconciliation(escritor, reconciliacao);
  for (const part of escritor.registro().partes) {
    if (["falhou", "bloqueada"].includes(part.estado) || idsParaRefazer.includes(part.id)) await escritor.mudarParte(part.id, "pendente");
  }
}
