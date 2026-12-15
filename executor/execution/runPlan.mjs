// Runs a plan end to end: creates the integration branch, runs the waves in order, merges what became ready,
// and with everything ready runs the full check on the integration. The base branch (the owner's main) is never touched.
// The execution's lock stays with this process from the record to the end; the common core with the resume is in conductExecution.
import path from "node:path";
import { validatePlan } from "../plan/validatePlan.mjs";
import { createIntegrationBranch } from "../worktrees/createIntegrationBranch.mjs";
import { resolveBase } from "../worktrees/resolveBase.mjs";
import { withLockedExecution } from "./withLockedExecution.mjs";
import { conductExecution } from "./conductExecution.mjs";
import { checkPlanAdapters } from "./checkPlanAdapters.mjs";
import { createRecordWriter } from "./recordWriter.mjs";
import { ExecutionError } from "./executionError.mjs";
import { generateExecutionId } from "./generateExecutionId.mjs";
import { writePlan } from "./writePlan.mjs";
import { writeRecord } from "./writeRecord.mjs";
import { readQuotaDecision } from "./readQuotaDecision.mjs";
import { createExecutionRecord } from "./executionRecord.mjs";

/**
 * @param {{
 *   plano: import("../plan/validatePlan.mjs").Plano,
 *   raizDoRepo: string, pastaTemporaria: string, executionsFolder: string,
 *   adaptadores: Record<string, Function>,
 *   base?: string, seguirNoLimite?: boolean, sinal?: AbortSignal,
 *   lerCota?: () => Promise<string>, agora?: () => Date, gerarId?: (data: Date) => string, avisar?: (linha: string) => void,
 *   reviewer?: Function, prazoDoRevisorEmMs?: number,
 *   gravar?: typeof writeRecord, maximoSimultaneo?: number, prazoDoAdaptadorEmMs?: number, prazoDoCheckEmMs?: number, runCheck?: Function
 * }} dados raizDoRepo and pastaTemporaria already with the real path (realpath)
 * @returns {Promise<{ id: string, pastaDaExecucao: string, branchDaIntegracao: string | null, situacao: string, codigo: number, motivo: string | null, notas: string[] }>}
 * @throws {ExecutionError} invalid plan, a part without an adapter or a base that does not exist: before creating anything (wrong use, code 2)
 * @throws {Error} the record could neither be saved nor closed (code 1)
 */
export async function runPlan({
  plano, raizDoRepo, pastaTemporaria, executionsFolder, adaptadores, base = "HEAD", seguirNoLimite = false, sinal,
  lerCota = readQuotaDecision, agora = () => new Date(), gerarId = generateExecutionId, avisar = () => {},
  gravar, maximoSimultaneo, prazoDoAdaptadorEmMs, prazoDoCheckEmMs, runCheck, reviewer, prazoDoRevisorEmMs,
}) {
  const validation = validatePlan(plano);
  if (!validation.valido) throw new ExecutionError(`invalid plan: ${validation.erros.join("; ")}`);
  checkPlanAdapters({ plano, adaptadores, reviewer });
  let shaDaBase;
  try {
    shaDaBase = await resolveBase({ raizDoRepo, base });
  } catch (error) {
    throw new ExecutionError(`invalid base: ${error.message}`, { cause: error });
  }

  const inicio = agora();
  const id = gerarId(inicio);
  const pastaDaExecucao = path.join(executionsFolder, id);
  await writePlan(pastaDaExecucao, plano);
  return withLockedExecution(pastaDaExecucao, async () => {
    const escritor = createRecordWriter({
      pasta: pastaDaExecucao,
      registro: createExecutionRecord({ id, plano, base: shaDaBase, seguirNoLimite, inicio }),
      agora,
      gravar,
    });
    await escritor.gravarAgora();
    return conductExecution({
      id, plano, ondas: validation.ondas, shaDaBase, raizDoRepo, pastaTemporaria, pastaDaExecucao, escritor, adaptadores, seguirNoLimite, sinal,
      lerCota, agora, avisar,
      prepararIntegracao: async () => {
        const { branch } = await createIntegrationBranch({ raizDoRepo, execucao: id, base: shaDaBase });
        await escritor.acrescentar({ integracao: { branch, base: shaDaBase } });
        avisar(`execution ${id}: integration on ${branch}`);
        return branch;
      },
      opcoes: { maximoSimultaneo, prazoDoAdaptadorEmMs, prazoDoCheckEmMs, runCheck, reviewer, prazoDoRevisorEmMs },
    });
  }, avisar);
}
