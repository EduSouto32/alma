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

export function recusar(message) {
  console.error(message);
  process.exitCode = CODE_MISUSE;
}

/**
 * @param {(environment: {
 *   raizDoRepo: string, pastaTemporaria: string, executionsFolder: string, sinal: AbortSignal, avisar: (line: string) => void,
 *   aoTerminar: (cleanup: () => Promise<void>) => void
 * }) => Promise<{ situacao: string, codigo: number, motivo: string | null, notas: string[], branchDaIntegracao: string | null, pastaDaExecucao: string }>} run
 *   aoTerminar registers the cleanup (the adapters' temporary folder) that runs at the end, with or without an error
 */
export async function runExecutorCommand(run) {
  let raizDoRepo;
  let pastaTemporaria;
  try {
    ({ raizDoRepo, pastaTemporaria } = await openRepository());
  } catch (error) {
    if (error instanceof RepositoryError) return recusar(error.message);
    throw error;
  }

  const controller = new AbortController();
  const detach = linkInterruption(controller); // before assembling: interrupting during the assembly also deletes the temporary folder
  let cleanup = async () => {};
  try {
    const result = await run({
      raizDoRepo, pastaTemporaria, executionsFolder: executionsFolder(raizDoRepo), sinal: controller.signal,
      avisar: (line) => console.log(line), aoTerminar: (cleanupFn) => { cleanup = cleanupFn; },
    });
    for (const note of result.notas) console.log(`Attention, ${note}`);
    if (result.motivo) console.log(`Reason: ${result.motivo}`);
    console.log(`Situation: ${result.situacao}. Integration: ${result.branchDaIntegracao ?? "(not created)"}. Record: ${result.pastaDaExecucao}`);
    process.exitCode = result.codigo;
  } catch (error) {
    if (error instanceof AdapterBuildError) return recusar(error.message);
    if (error instanceof ExecutionError) return recusar(`${error.name}: ${error.message}`);
    console.error(`${error.name}: ${error.message}`);
    process.exitCode = FAILURE_CODE;
  } finally {
    detach();
    await cleanWithWarning(cleanup, (line) => console.error(line));
  }
}
