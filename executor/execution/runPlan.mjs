// Roda um plano de ponta a ponta: cria a branch de integração, roda as ondas na ordem, junta o que ficou pronto,
// e com tudo pronto roda o check completo na integração. A branch da base (a main do dono) nunca é tocada.
// A trava da execução fica com este processo do registro ao fim; o miolo comum com a retomada está em conductExecution.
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
 * }} dados raizDoRepo e pastaTemporaria já com o caminho real (realpath)
 * @returns {Promise<{ id: string, pastaDaExecucao: string, branchDaIntegracao: string | null, situacao: string, codigo: number, motivo: string | null, notas: string[] }>}
 * @throws {ExecutionError} plano inválido, parte sem adaptador ou base que não existe: antes de criar qualquer coisa (uso errado, código 2)
 * @throws {Error} o registro não pôde ser gravado nem fechado (código 1)
 */
export async function runPlan({
  plano, raizDoRepo, pastaTemporaria, executionsFolder, adaptadores, base = "HEAD", seguirNoLimite = false, sinal,
  lerCota = readQuotaDecision, agora = () => new Date(), gerarId = generateExecutionId, avisar = () => {},
  gravar, maximoSimultaneo, prazoDoAdaptadorEmMs, prazoDoCheckEmMs, runCheck, reviewer, prazoDoRevisorEmMs,
}) {
  const validacao = validatePlan(plano);
  if (!validacao.valido) throw new ExecutionError(`plano inválido: ${validacao.erros.join("; ")}`);
  checkPlanAdapters({ plano, adaptadores, reviewer });
  let shaDaBase;
  try {
    shaDaBase = await resolveBase({ raizDoRepo, base });
  } catch (erro) {
    throw new ExecutionError(`base inválida: ${erro.message}`, { cause: erro });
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
      id, plano, ondas: validacao.ondas, shaDaBase, raizDoRepo, pastaTemporaria, pastaDaExecucao, escritor, adaptadores, seguirNoLimite, sinal,
      lerCota, agora, avisar,
      prepararIntegracao: async () => {
        const { branch } = await createIntegrationBranch({ raizDoRepo, execucao: id, base: shaDaBase });
        await escritor.acrescentar({ integracao: { branch, base: shaDaBase } });
        avisar(`execução ${id}: integração em ${branch}`);
        return branch;
      },
      opcoes: { maximoSimultaneo, prazoDoAdaptadorEmMs, prazoDoCheckEmMs, runCheck, reviewer, prazoDoRevisorEmMs },
    });
  }, avisar);
}
