// Continues an execution that stopped (failure, block, quota, interruption or dead process) with the plan it stored.
// Locks the execution before reading the record and only releases it at the end. First reconciles the record with git (see
// reconcileWithIntegration); then falhou and bloqueada go back to pendente, and only the pendentes run: prontas never run again.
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
 *   sinal?: AbortSignal, lerCota?: () => Promise<string>, agora?: () => Date, avisar?: (line: string) => void,
 *   gravar?: Function, maximoSimultaneo?: number, prazoDoAdaptadorEmMs?: number, prazoDoCheckEmMs?: number, runCheck?: Function, prazoDoRevisorEmMs?: number
 * }} dados montar receives the stored plan (already validated) and returns its adapters
 * @returns {Promise<{ id: string, pastaDaExecucao: string, branchDaIntegracao: string | null, situacao: string, codigo: number, motivo: string | null, notas: string[] }>}
 * @throws {ExecutionError} nothing to resume, execution without a plan or part outside the plan, wrong use of refazer, lost integration: before changing the record (code 2)
 * @throws {Error} the record could not be written or closed (code 1)
 */
export async function resumeExecution({
  id, refazer = [], seguirNoLimite = false, raizDoRepo, pastaTemporaria, executionsFolder, montar, sinal,
  lerCota = readQuotaDecision, agora = () => new Date(), avisar = () => {},
  gravar, maximoSimultaneo, prazoDoAdaptadorEmMs, prazoDoCheckEmMs, runCheck, prazoDoRevisorEmMs,
}) {
  const pastaDaExecucao = executionLocation(executionsFolder, id);
  return withLockedExecution(pastaDaExecucao, async () => {
    const registro = await readRecord(pastaDaExecucao);
    if (registro.situacao === "concluida") throw new ExecutionError(`execution ${id} is already concluida: there is nothing to resume`);
    const { plano, ondas } = await readStoredPlan(pastaDaExecucao, registro);
    const idsToRedo = [...new Set(refazer)];
    const outsidePlan = idsToRedo.filter((parte) => !plano.partes.some((item) => item.id === parte));
    if (outsidePlan.length > 0) throw new ExecutionError(`--refazer with a part that is not in the plan: ${outsidePlan.join(", ")}`);

    const branch = integrationBranchName(id);
    const integrationExists = await localBranchExists({ raizDoRepo, branch });
    const merges = integrationExists
      ? await readMergesInIntegration({ raizDoRepo, base: registro.base, branchDaIntegracao: branch, idsDasPartes: plano.partes.map((parte) => parte.id) })
      : new Set();
    const reconciliacao = planReconciliation(registro.partes, merges);
    const stateAfter = (parte) => reconciliacao.get(parte.id) ?? parte.estado;
    const ready = registro.partes.filter((parte) => stateAfter(parte) === "pronta").map((parte) => parte.id);
    if (!integrationExists && ready.length > 0) {
      throw new ExecutionError(`the integration branch ${branch} no longer exists, but there are ready parts (${ready.join(", ")}): recreating it would lose them`);
    }
    const notAwaiting = registro.partes.filter((parte) => idsToRedo.includes(parte.id) && stateAfter(parte) !== "aguardando-revisao");
    if (notAwaiting.length > 0) {
      throw new ExecutionError(`--refazer only applies to a part in aguardando-revisao: ${notAwaiting.map((parte) => `${parte.id} (${stateAfter(parte)})`).join(", ")}`);
    }

    const { adaptadores, reviewer } = await montar(plano);
    checkPlanAdapters({ plano, adaptadores, reviewer });

    const escritor = createRecordWriter({ pasta: pastaDaExecucao, registro, agora, gravar });
    const inicio = agora();
    return conductExecution({
      id, plano, ondas, shaDaBase: registro.base, raizDoRepo, pastaTemporaria, pastaDaExecucao, escritor, adaptadores, seguirNoLimite, sinal,
      lerCota, agora, avisar, branchDaIntegracao: integrationExists ? branch : null, notas: [...new Set(registro.notas ?? [])],
      prepararIntegracao: async () => {
        await prepareRecordForResume({ escritor, registro, reconciliacao, idsParaRefazer: idsToRedo, seguirNoLimite, inicio });
        avisar(`execution ${id}: resumed; ready: ${ready.length}/${plano.partes.length}`);
        if (!integrationExists) {
          await createIntegrationBranch({ raizDoRepo, execucao: id, base: registro.base });
          await escritor.acrescentar({ integracao: { branch, base: registro.base } });
          avisar(`execution ${id}: integration recreated on ${branch}`);
        }
        return branch;
      },
      opcoes: { maximoSimultaneo, prazoDoAdaptadorEmMs, prazoDoCheckEmMs, runCheck, reviewer, prazoDoRevisorEmMs },
    });
  }, avisar);
}
