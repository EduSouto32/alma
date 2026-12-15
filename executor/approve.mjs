#!/usr/bin/env node
// node executor/approve.mjs <execution> <part>
// Approves a part in awaiting-review by hand and merges its recorded commit into the integration.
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
  const [execution, part, ...extra] = process.argv.slice(2);
  if (!execution || !part || extra.length > 0) return refuse(USAGE);

  try {
    const { repoRoot, tempFolder } = await openRepository();
    const result = await approvePart({ repoRoot, tempFolder, executionsFolder: executionsFolder(repoRoot), execution, part, warn: (line) => console.log(line) });
    if (!result.approved) {
      console.error(result.reason);
      process.exitCode = FAILURE_CODE;
      return;
    }
    if (result.note) console.log(`Attention, ${result.note}`);
    console.log(`Part ${part} approved and merged into the integration. To continue the rest of the execution: node executor/resume.mjs ${execution}`);
  } catch (error) {
    if (error instanceof RepositoryError || error instanceof ExecutionError) return refuse(`${error.name}: ${error.message}`);
    console.error(`${error.name}: ${error.message}`);
    process.exitCode = FAILURE_CODE;
  }
}

await main();
