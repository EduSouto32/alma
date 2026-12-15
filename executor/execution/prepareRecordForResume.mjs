// Grava no registro o começo da retomada: o registro da retomada, a reconciliação com o git e a volta a pendente.
// Só roda dentro da parte protegida de conductExecution: se uma gravação falhar, a execução ainda é fechada.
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
  for (const parte of escritor.registro().partes) {
    if (["falhou", "bloqueada"].includes(parte.estado) || idsParaRefazer.includes(parte.id)) await escritor.mudarParte(parte.id, "pendente");
  }
}
