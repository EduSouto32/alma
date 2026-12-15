#!/usr/bin/env node
// node executor/approve.mjs <execution> <part>
// Approves a part in aguardando-revisao by hand and merges its recorded commit into the integration.
// Exit: 0 approved, 1 could not merge or infrastructure error, 2 wrong usage or refusal.
import { openRepository } from "./openRepository.mjs";
import { RepositoryError } from "./repositoryError.mjs";
import { approvePart } from "./execution/approvePart.mjs";
import { ExecutionError } from "./execution/executionError.mjs";
import { executionsFolder } from "./execution/executionsFolder.mjs";

const CODE_MISUSE = 2;
const FAILURE_CODE = 1;
const USAGE = "Usage: node executor/approve.mjs <execution> <part>";

function refuse(message) {
  console.error(message);
  process.exitCode = CODE_MISUSE;
}

async function main() {
  const [execucao, parte, ...extra] = process.argv.slice(2);
  if (!execucao || !parte || extra.length > 0) return refuse(USAGE);

  try {
    const { raizDoRepo, pastaTemporaria } = await openRepository();
    const result = await approvePart({ raizDoRepo, pastaTemporaria, executionsFolder: executionsFolder(raizDoRepo), execucao, parte, avisar: (line) => console.log(line) });
    if (!result.aprovada) {
      console.error(result.motivo);
      process.exitCode = FAILURE_CODE;
      return;
    }
    if (result.nota) console.log(`Attention, ${result.nota}`);
    console.log(`Part ${parte} approved and merged into the integration. To continue the rest of the execution: node executor/resume.mjs ${execucao}`);
  } catch (error) {
    if (error instanceof RepositoryError || error instanceof ExecutionError) return refuse(`${error.name}: ${error.message}`);
    console.error(`${error.name}: ${error.message}`);
    process.exitCode = FAILURE_CODE;
  }
}

await main();
