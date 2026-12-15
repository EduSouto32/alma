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
 *   plan: import("../plan/validatePlan.mjs").Plan,
 *   repoRoot: string, tempFolder: string, executionsFolder: string,
 *   adapters: Record<string, Function>,
 *   base?: string, ignoreLimit?: boolean, signal?: AbortSignal,
 *   readQuota?: () => Promise<string>, now?: () => Date, generateId?: (data: Date) => string, warn?: (line: string) => void,
 *   reviewer?: Function, reviewerTimeoutMs?: number,
 *   write?: typeof writeRecord, maxConcurrent?: number, adapterTimeoutMs?: number, checkTimeoutMs?: number, runCheck?: Function
 * }} data repoRoot and tempFolder already with the real path (realpath)
 * @returns {Promise<{ id: string, executionFolder: string, integrationBranch: string | null, status: string, code: number, reason: string | null, notes: string[] }>}
 * @throws {ExecutionError} invalid plan, a part without an adapter or a base that does not exist: before creating anything (wrong use, code 2)
 * @throws {Error} the record could neither be saved nor closed (code 1)
 */
export async function runPlan({
  plan, repoRoot, tempFolder, executionsFolder, adapters, base = "HEAD", ignoreLimit = false, signal,
  readQuota = readQuotaDecision, now = () => new Date(), generateId = generateExecutionId, warn = () => {},
  write, maxConcurrent, adapterTimeoutMs, checkTimeoutMs, runCheck, reviewer, reviewerTimeoutMs,
}) {
  const validation = validatePlan(plan);
  if (!validation.valid) throw new ExecutionError(`invalid plan: ${validation.errors.join("; ")}`);
  checkPlanAdapters({ plan, adapters, reviewer });
  let baseSha;
  try {
    baseSha = await resolveBase({ repoRoot, base });
  } catch (error) {
    throw new ExecutionError(`invalid base: ${error.message}`, { cause: error });
  }

  const start = now();
  const id = generateId(start);
  const executionFolder = path.join(executionsFolder, id);
  await writePlan(executionFolder, plan);
  return withLockedExecution(executionFolder, async () => {
    const writer = createRecordWriter({
      folder: executionFolder,
      record: createExecutionRecord({ id, plan, base: baseSha, ignoreLimit, start }),
      now,
      write,
    });
    await writer.writeNow();
    return conductExecution({
      id, plan, waves: validation.waves, baseSha, repoRoot, tempFolder, executionFolder, writer, adapters, ignoreLimit, signal,
      readQuota, now, warn,
      prepareIntegration: async () => {
        const { branch } = await createIntegrationBranch({ repoRoot, execution: id, base: baseSha });
        await writer.append({ integration: { branch, base: baseSha } });
        warn(`execution ${id}: integration on ${branch}`);
        return branch;
      },
      options: { maxConcurrent, adapterTimeoutMs, checkTimeoutMs, runCheck, reviewer, reviewerTimeoutMs },
    });
  }, warn);
}
