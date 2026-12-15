// Continues an execution that stopped (failure, block, quota, interruption or dead process) with the plan it stored.
// Locks the execution before reading the record and only releases it at the end. First reconciles the record with git (see
// reconcileWithIntegration); then failed and blocked go back to pending, and only the pending run: done never run again.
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
 *   id: string, redo?: string[], ignoreLimit?: boolean,
 *   repoRoot: string, tempFolder: string, executionsFolder: string,
 *   mount: (plan: import("../plan/validatePlan.mjs").Plan) => Promise<{ adapters: Record<string, Function>, reviewer?: Function }>,
 *   signal?: AbortSignal, readQuota?: () => Promise<string>, now?: () => Date, warn?: (line: string) => void,
 *   write?: Function, maxConcurrent?: number, adapterTimeoutMs?: number, checkTimeoutMs?: number, runCheck?: Function, reviewerTimeoutMs?: number
 * }} data mount receives the stored plan (already validated) and returns its adapters
 * @returns {Promise<{ id: string, executionFolder: string, integrationBranch: string | null, status: string, code: number, reason: string | null, notes: string[] }>}
 * @throws {ExecutionError} nothing to resume, execution without a plan or part outside the plan, wrong use of redo, lost integration: before changing the record (code 2)
 * @throws {Error} the record could not be written or closed (code 1)
 */
export async function resumeExecution({
  id, redo = [], ignoreLimit = false, repoRoot, tempFolder, executionsFolder, mount, signal,
  readQuota = readQuotaDecision, now = () => new Date(), warn = () => {},
  write, maxConcurrent, adapterTimeoutMs, checkTimeoutMs, runCheck, reviewerTimeoutMs,
}) {
  const executionFolder = executionLocation(executionsFolder, id);
  return withLockedExecution(executionFolder, async () => {
    const record = await readRecord(executionFolder);
    if (record.status === "completed") throw new ExecutionError(`execution ${id} is already completed: there is nothing to resume`);
    const { plan, waves } = await readStoredPlan(executionFolder, record);
    const idsToRedo = [...new Set(redo)];
    const outsidePlan = idsToRedo.filter((part) => !plan.parts.some((item) => item.id === part));
    if (outsidePlan.length > 0) throw new ExecutionError(`--redo with a part that is not in the plan: ${outsidePlan.join(", ")}`);

    const branch = integrationBranchName(id);
    const integrationExists = await localBranchExists({ repoRoot, branch });
    const merges = integrationExists
      ? await readMergesInIntegration({ repoRoot, base: record.base, integrationBranch: branch, partIds: plan.parts.map((part) => part.id) })
      : new Set();
    const reconciliation = planReconciliation(record.parts, merges);
    const stateAfter = (part) => reconciliation.get(part.id) ?? part.state;
    const ready = record.parts.filter((part) => stateAfter(part) === "done").map((part) => part.id);
    if (!integrationExists && ready.length > 0) {
      throw new ExecutionError(`the integration branch ${branch} no longer exists, but there are ready parts (${ready.join(", ")}): recreating it would lose them`);
    }
    const notAwaiting = record.parts.filter((part) => idsToRedo.includes(part.id) && stateAfter(part) !== "awaiting-review");
    if (notAwaiting.length > 0) {
      throw new ExecutionError(`--redo only applies to a part in awaiting-review: ${notAwaiting.map((part) => `${part.id} (${stateAfter(part)})`).join(", ")}`);
    }

    const { adapters, reviewer } = await mount(plan);
    checkPlanAdapters({ plan, adapters, reviewer });

    const writer = createRecordWriter({ folder: executionFolder, record, now, write });
    const start = now();
    return conductExecution({
      id, plan, waves, baseSha: record.base, repoRoot, tempFolder, executionFolder, writer, adapters, ignoreLimit, signal,
      readQuota, now, warn, integrationBranch: integrationExists ? branch : null, notes: [...new Set(record.notes ?? [])],
      prepareIntegration: async () => {
        await prepareRecordForResume({ writer, record, reconciliation, idsToRedo, ignoreLimit, start });
        warn(`execution ${id}: resumed; ready: ${ready.length}/${plan.parts.length}`);
        if (!integrationExists) {
          await createIntegrationBranch({ repoRoot, execution: id, base: record.base });
          await writer.append({ integration: { branch, base: record.base } });
          warn(`execution ${id}: integration recreated on ${branch}`);
        }
        return branch;
      },
      options: { maxConcurrent, adapterTimeoutMs, checkTimeoutMs, runCheck, reviewer, reviewerTimeoutMs },
    });
  }, warn);
}
