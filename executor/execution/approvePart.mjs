// Manual approval of a part in aguardando-revisao: merges into the integration exactly the commit the record holds
// (the one that passed the check) and marks the part done. Does not run other parts or the final check: that belongs to the resume.
import { MergeConflictError } from "../worktrees/mergeConflictError.mjs";
import { withLockedExecution } from "./withLockedExecution.mjs";
import { ExecutionError } from "./executionError.mjs";
import { mergeAndComplete } from "./partOutcomes.mjs";
import { createRecordWriter } from "./recordWriter.mjs";
import { createSerialQueue } from "./serialQueue.mjs";
import { readRecord } from "./readRecord.mjs";
import { updatePartState } from "./executionRecord.mjs";
import { executionLocation } from "./executionLocation.mjs";

const APPROVAL_SUMMARY = "approved by hand";

/**
 * @param {{ raizDoRepo: string, pastaTemporaria: string, executionsFolder: string, execucao: string, parte: string,
 *           agora?: () => Date, gravar?: Function, avisar?: (linha: string) => void }} dados
 * @returns {Promise<{ aprovada: true, nota: string | null } | { aprovada: false, motivo: string }>}
 *   aprovada false: nothing was merged and the part stays in aguardando-revisao
 * @throws {ExecutionError} the execution or the part does not exist, the part is not awaiting review, or the execution is running
 */
export async function approvePart({ raizDoRepo, pastaTemporaria, executionsFolder, execucao, parte: partId, agora = () => new Date(), gravar, avisar }) {
  const executionFolder = executionLocation(executionsFolder, execucao);
  return withLockedExecution(executionFolder, async () => {
    const registro = await readRecord(executionFolder);
    const parte = registro.partes.find((item) => item.id === partId);
    if (!parte) throw new ExecutionError(`part ${JSON.stringify(partId)} does not exist in execution ${execucao}`);
    if (parte.estado !== "aguardando-revisao") {
      throw new ExecutionError(`only a part in aguardando-revisao can be approved: part ${partId} is ${parte.estado}`);
    }
    if (!parte.worktree || !parte.sha) {
      throw new ExecutionError(`part ${partId} has no recorded worktree and commit: there is nothing to merge; ${howToRedo(execucao, partId)}`);
    }
    const integrationBranch = registro.integracao?.branch;
    if (!integrationBranch) throw new ExecutionError(`execution ${execucao} has no recorded integration branch`);

    const writer = createRecordWriter({ pasta: executionFolder, registro, agora, gravar });
    // revisar: true makes a branch that moved away from the recorded sha leave the part in aguardando-revisao, instead of failing.
    const outcome = await merge({
      parte: { id: parte.id, revisar: true }, worktree: parte.worktree, execucao, raizDoRepo, pastaTemporaria, branchDaIntegracao: integrationBranch,
      filaDoGit: createSerialQueue(),
    }, parte.sha, execucao);
    if (outcome.estado !== "pronta") return { aprovada: false, motivo: outcome.motivo };

    const instant = agora();
    const resumo = [parte.resumo, APPROVAL_SUMMARY, outcome.nota].filter(Boolean).join("\n");
    const next = updatePartState(writer.registro(), { parte: parte.id, estado: "pronta", instante: instant, resumo });
    try {
      await writer.acrescentar({
        partes: next.partes.map((item) => (item.id === parte.id ? { ...item, aprovacao: { instante: instant.toISOString() } } : item)),
      });
    } catch (error) {
      // The merge is not undone: approving again would no longer find the branch. The resume reconciles the record with the integration.
      throw new Error(`the part is already in the integration, but the record was not saved; run node executor/resume.mjs ${execucao}`, { cause: error });
    }
    return { aprovada: true, nota: outcome.nota ?? null };
  }, avisar);
}

const howToRedo = (execucao, parte) => `to redo it from the current integration: node executor/resume.mjs ${execucao} --refazer ${parte}`;

/** @returns {Promise<{ estado: "pronta", nota?: string } | { estado: "aguardando-revisao", motivo: string }>} */
async function merge(dados, sha, execucao) {
  const { branch } = dados.worktree;
  const parteId = dados.parte.id;
  try {
    const outcome = await mergeAndComplete(dados, APPROVAL_SUMMARY, "", sha);
    if (outcome.estado === "pronta") return { estado: "pronta", nota: outcome.nota };
    return {
      estado: "aguardando-revisao",
      motivo: `not merged: ${outcome.motivo}\nThe part stays in aguardando-revisao. The recorded commit is ${sha}: reset branch ${branch} to it in the worktree and approve again, or ${howToRedo(execucao, parteId)}`,
    };
  } catch (error) {
    if (!(error instanceof MergeConflictError)) throw error;
    return {
      estado: "aguardando-revisao",
      motivo: `not merged: ${error.message}\nThe part stays in aguardando-revisao. Do not touch the branch (changing the commit makes the approval refuse): ${howToRedo(execucao, parteId)}`,
    };
  }
}
