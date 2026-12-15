// What run.mjs and resume.mjs share: opening the repository, linking the interruption, printing the result and translating
// each outcome into the exit code (0 all ready, 1 failed or errored, 3 stopped by the quota, 2 wrong usage or refused).
import { openRepository } from "./openRepository.mjs";
import { AdapterBuildError } from "./adapterBuildError.mjs";
import { RepositoryError } from "./repositoryError.mjs";
import { ExecutionError } from "./execution/executionError.mjs";
import { linkInterruption } from "./execution/linkInterruption.mjs";
import { executionsFolder } from "./execution/executionsFolder.mjs";
import { cleanWithWarning } from "./cleanWithWarning.mjs";

export const CODE_MISUSE = 2;
const FAILURE_CODE = 1;

export function refuse(message) {
  console.error(message);
  process.exitCode = CODE_MISUSE;
}

/**
 * @param {(environment: {
 *   repoRoot: string, tempFolder: string, executionsFolder: string, signal: AbortSignal, warn: (line: string) => void,
 *   onFinish: (cleanup: () => Promise<void>) => void
 * }) => Promise<{ status: string, code: number, reason: string | null, notes: string[], integrationBranch: string | null, executionFolder: string }>} run
 *   onFinish registers the cleanup (the adapters' temporary folder) that runs at the end, with or without an error
 */
export async function runExecutorCommand(run) {
  let repoRoot;
  let tempFolder;
  try {
    ({ repoRoot, tempFolder } = await openRepository());
  } catch (error) {
    if (error instanceof RepositoryError) return refuse(error.message);
    throw error;
  }

  const controller = new AbortController();
  const detach = linkInterruption(controller); // before assembling: interrupting during the assembly also deletes the temporary folder
  let cleanup = async () => {};
  try {
    const result = await run({
      repoRoot, tempFolder, executionsFolder: executionsFolder(repoRoot), signal: controller.signal,
      warn: (line) => console.log(line), onFinish: (cleanupFn) => { cleanup = cleanupFn; },
    });
    for (const note of result.notes) console.log(`Attention, ${note}`);
    if (result.reason) console.log(`Reason: ${result.reason}`);
    console.log(`Situation: ${result.status}. Integration: ${result.integrationBranch ?? "(not created)"}. Record: ${result.executionFolder}`);
    process.exitCode = result.code;
  } catch (error) {
    if (error instanceof AdapterBuildError) return refuse(error.message);
    if (error instanceof ExecutionError) return refuse(`${error.name}: ${error.message}`);
    console.error(`${error.name}: ${error.message}`);
    process.exitCode = FAILURE_CODE;
  } finally {
    detach();
    await cleanWithWarning(cleanup, (line) => console.error(line));
  }
}
