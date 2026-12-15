// The common core of runPlan and resumeExecution: prepares the integration, runs the waves, runs the final check if everything
// is ready and closes the record. Once the record exists, the execution ALWAYS closes it, whatever the error.
import { runWaves } from "./runWaves.mjs";
import { createSerialQueue } from "./serialQueue.mjs";
import { closeExecution } from "./closeExecution.mjs";
import { verifyIntegration } from "./verifyIntegration.mjs";

/**
 * @param {{
 *   id: string, plano: import("../plan/validatePlan.mjs").Plano, ondas: string[][], shaDaBase: string,
 *   raizDoRepo: string, pastaTemporaria: string, pastaDaExecucao: string, escritor: ReturnType<typeof import("./recordWriter.mjs").createRecordWriter>,
 *   adaptadores: Record<string, Function>, seguirNoLimite: boolean, sinal?: AbortSignal,
 *   lerCota: () => Promise<string>, agora: () => Date, avisar: (linha: string) => void,
 *   notas?: string[], branchDaIntegracao?: string | null (the one that already exists, so closing does not erase it from the record if the preparation fails),
 *   prepararIntegracao: () => Promise<string>,
 *   opcoes?: { maximoSimultaneo?: number, prazoDoAdaptadorEmMs?: number, prazoDoCheckEmMs?: number, runCheck?: Function, reviewer?: Function, prazoDoRevisorEmMs?: number }
 * }} dados prepararIntegracao returns the integration branch (creates or checks it); its error becomes an infrastructure error
 */
export async function conductExecution({
  id, plano, ondas, shaDaBase, raizDoRepo, pastaTemporaria, pastaDaExecucao, escritor, adaptadores, seguirNoLimite, sinal,
  lerCota, agora, avisar, notas = [], branchDaIntegracao: knownBranch = null, prepararIntegracao, opcoes = {},
}) {
  const filaDoGit = createSerialQueue();
  let branchDaIntegracao = knownBranch;
  let paradaPelaCota = false;
  let checkFinal = null;
  let erroDeInfra = null;
  try {
    branchDaIntegracao = await prepararIntegracao();
    const context = {
      execucao: id, check: plano.check, raizDoRepo, branchDaIntegracao, pastaTemporaria, pastaDaExecucao,
      escritor, filaDoGit, adaptadores, avisar, notas, sinal, ...opcoes,
    };
    paradaPelaCota = await runWaves({ plano, ondas, contexto: context, escritor, seguirNoLimite, lerCota, avisar });
    const allReady = escritor.registro().partes.every((parte) => parte.estado === "pronta");
    if (!paradaPelaCota && allReady && !sinal?.aborted) {
      checkFinal = await verifyIntegration({
        raizDoRepo, execucao: id, branchDaIntegracao, pastaTemporaria, pastaDaExecucao, check: plano.check,
        idsDasPartes: plano.partes.map((parte) => parte.id), filaDoGit, prazoEmMs: opcoes.prazoDoCheckEmMs, runCheck: opcoes.runCheck, sinal,
      });
      if (checkFinal.nota) notas.push(`final check: ${checkFinal.nota}`);
    }
  } catch (error) {
    erroDeInfra = error;
    avisar(`infrastructure error: ${error.message}`);
  }
  return closeExecution({
    id, pastaDaExecucao, branchDaIntegracao, shaDaBase, escritor, raizDoRepo, paradaPelaCota, checkFinal, erroDeInfra, notas,
    interrompida: sinal?.aborted === true, agora,
  });
}
