// O miolo comum de runPlan e resumeExecution: prepara a integração, roda as ondas, roda o check final se tudo
// ficou pronto e fecha o registro. Depois que o registro existe, a execução SEMPRE o fecha, qualquer que seja o erro.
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
 *   notas?: string[], branchDaIntegracao?: string | null (a que já existe, para o fechamento não apagá-la do registro se o preparo falhar),
 *   prepararIntegracao: () => Promise<string>,
 *   opcoes?: { maximoSimultaneo?: number, prazoDoAdaptadorEmMs?: number, prazoDoCheckEmMs?: number, runCheck?: Function, reviewer?: Function, prazoDoRevisorEmMs?: number }
 * }} dados prepararIntegracao devolve a branch de integração (cria ou confere); o erro dela vira erro de infraestrutura
 */
export async function conductExecution({
  id, plano, ondas, shaDaBase, raizDoRepo, pastaTemporaria, pastaDaExecucao, escritor, adaptadores, seguirNoLimite, sinal,
  lerCota, agora, avisar, notas = [], branchDaIntegracao: branchConhecida = null, prepararIntegracao, opcoes = {},
}) {
  const filaDoGit = createSerialQueue();
  let branchDaIntegracao = branchConhecida;
  let paradaPelaCota = false;
  let checkFinal = null;
  let erroDeInfra = null;
  try {
    branchDaIntegracao = await prepararIntegracao();
    const contexto = {
      execucao: id, check: plano.check, raizDoRepo, branchDaIntegracao, pastaTemporaria, pastaDaExecucao,
      escritor, filaDoGit, adaptadores, avisar, notas, sinal, ...opcoes,
    };
    paradaPelaCota = await runWaves({ plano, ondas, contexto, escritor, seguirNoLimite, lerCota, avisar });
    const todasProntas = escritor.registro().partes.every((parte) => parte.estado === "pronta");
    if (!paradaPelaCota && todasProntas && !sinal?.aborted) {
      checkFinal = await verifyIntegration({
        raizDoRepo, execucao: id, branchDaIntegracao, pastaTemporaria, pastaDaExecucao, check: plano.check,
        idsDasPartes: plano.partes.map((parte) => parte.id), filaDoGit, prazoEmMs: opcoes.prazoDoCheckEmMs, runCheck: opcoes.runCheck, sinal,
      });
      if (checkFinal.nota) notas.push(`check final: ${checkFinal.nota}`);
    }
  } catch (erro) {
    erroDeInfra = erro;
    avisar(`erro de infraestrutura: ${erro.message}`);
  }
  return closeExecution({
    id, pastaDaExecucao, branchDaIntegracao, shaDaBase, escritor, raizDoRepo, paradaPelaCota, checkFinal, erroDeInfra, notas,
    interrompida: sinal?.aborted === true, agora,
  });
}
