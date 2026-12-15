// Continua uma execução que parou (falha, bloqueio, cota, interrupção ou processo morto) com o plano que ela guardou.
// Trava a execução antes de ler o registro e só a solta no fim. Primeiro reconcilia o registro com o git (ver
// reconcileWithIntegration); depois falhou e bloqueada voltam a pendente, e só as pendentes rodam: prontas nunca rodam de novo.
import { createIntegrationBranch } from "../worktrees/createIntegrationBranch.mjs";
import { integrationBranchName } from "../worktrees/integrationBranchName.mjs";
import { localBranchExists } from "./localBranchExists.mjs";
import { withLockedExecution } from "./withLockedExecution.mjs";
import { conductExecution } from "./conductExecution.mjs";
import { checkPlanAdapters } from "./checkPlanAdapters.mjs";
import { ExecutionError } from "./executionError.mjs";
import { createRecordWriter } from "./recordWriter.mjs";
import { readQuotaDecision } from "./readQuotaDecision.mjs";
import { readMergesInIntegration } from "./readMergesInIntegration.mjs";
import { readStoredPlan } from "./readStoredPlan.mjs";
import { readRecord } from "./readRecord.mjs";
import { executionLocation } from "./executionLocation.mjs";
import { planReconciliation } from "./reconcileWithIntegration.mjs";
import { prepareRecordForResume } from "./prepareRecordForResume.mjs";

/**
 * @param {{
 *   id: string, refazer?: string[], seguirNoLimite?: boolean,
 *   raizDoRepo: string, pastaTemporaria: string, executionsFolder: string,
 *   montar: (plano: import("../plan/validatePlan.mjs").Plano) => Promise<{ adaptadores: Record<string, Function>, reviewer?: Function }>,
 *   sinal?: AbortSignal, lerCota?: () => Promise<string>, agora?: () => Date, avisar?: (linha: string) => void,
 *   gravar?: Function, maximoSimultaneo?: number, prazoDoAdaptadorEmMs?: number, prazoDoCheckEmMs?: number, runCheck?: Function, prazoDoRevisorEmMs?: number
 * }} dados montar recebe o plano guardado (já validado) e devolve os adaptadores dele
 * @returns {Promise<{ id: string, pastaDaExecucao: string, branchDaIntegracao: string | null, situacao: string, codigo: number, motivo: string | null, notas: string[] }>}
 * @throws {ExecutionError} nada a retomar, execução sem plano ou fora do plano, uso errado de refazer, integração perdida: antes de mudar o registro (código 2)
 * @throws {Error} o registro não pôde ser gravado nem fechado (código 1)
 */
export async function resumeExecution({
  id, refazer = [], seguirNoLimite = false, raizDoRepo, pastaTemporaria, executionsFolder, montar, sinal,
  lerCota = readQuotaDecision, agora = () => new Date(), avisar = () => {},
  gravar, maximoSimultaneo, prazoDoAdaptadorEmMs, prazoDoCheckEmMs, runCheck, prazoDoRevisorEmMs,
}) {
  const pastaDaExecucao = executionLocation(executionsFolder, id);
  return withLockedExecution(pastaDaExecucao, async () => {
    const registro = await readRecord(pastaDaExecucao);
    if (registro.situacao === "concluida") throw new ExecutionError(`a execução ${id} já está concluída: não há o que retomar`);
    const { plano, ondas } = await readStoredPlan(pastaDaExecucao, registro);
    const idsParaRefazer = [...new Set(refazer)];
    const foraDoPlano = idsParaRefazer.filter((parte) => !plano.partes.some((item) => item.id === parte));
    if (foraDoPlano.length > 0) throw new ExecutionError(`--refazer com parte que não está no plano: ${foraDoPlano.join(", ")}`);

    const branch = integrationBranchName(id);
    const integracaoExiste = await localBranchExists({ raizDoRepo, branch });
    const juntadas = integracaoExiste
      ? await readMergesInIntegration({ raizDoRepo, base: registro.base, branchDaIntegracao: branch, idsDasPartes: plano.partes.map((parte) => parte.id) })
      : new Set();
    const reconciliacao = planReconciliation(registro.partes, juntadas);
    const estadoDepois = (parte) => reconciliacao.get(parte.id) ?? parte.estado;
    const prontas = registro.partes.filter((parte) => estadoDepois(parte) === "pronta").map((parte) => parte.id);
    if (!integracaoExiste && prontas.length > 0) {
      throw new ExecutionError(`a branch de integração ${branch} não existe mais, mas há partes prontas (${prontas.join(", ")}): recriá-la as perderia`);
    }
    const naoAguardam = registro.partes.filter((parte) => idsParaRefazer.includes(parte.id) && estadoDepois(parte) !== "aguardando-revisao");
    if (naoAguardam.length > 0) {
      throw new ExecutionError(`--refazer só vale para parte aguardando-revisao: ${naoAguardam.map((parte) => `${parte.id} (${estadoDepois(parte)})`).join(", ")}`);
    }

    const { adaptadores, reviewer } = await montar(plano);
    checkPlanAdapters({ plano, adaptadores, reviewer });

    const escritor = createRecordWriter({ pasta: pastaDaExecucao, registro, agora, gravar });
    const inicio = agora();
    return conductExecution({
      id, plano, ondas, shaDaBase: registro.base, raizDoRepo, pastaTemporaria, pastaDaExecucao, escritor, adaptadores, seguirNoLimite, sinal,
      lerCota, agora, avisar, branchDaIntegracao: integracaoExiste ? branch : null, notas: [...new Set(registro.notas ?? [])],
      prepararIntegracao: async () => {
        await prepareRecordForResume({ escritor, registro, reconciliacao, idsParaRefazer, seguirNoLimite, inicio });
        avisar(`execução ${id}: retomada; prontas: ${prontas.length}/${plano.partes.length}`);
        if (!integracaoExiste) {
          await createIntegrationBranch({ raizDoRepo, execucao: id, base: registro.base });
          await escritor.acrescentar({ integracao: { branch, base: registro.base } });
          avisar(`execução ${id}: integração recriada em ${branch}`);
        }
        return branch;
      },
      opcoes: { maximoSimultaneo, prazoDoAdaptadorEmMs, prazoDoCheckEmMs, runCheck, reviewer, prazoDoRevisorEmMs },
    });
  }, avisar);
}
