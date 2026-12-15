#!/usr/bin/env node
// node executor/promote.mjs <execucao> <branch> [--mensagem <file>]
// Moves the integration of a finished execution onto <branch> (the one checked out), in a single commit, through the owner's hooks.
// Does not push. Exit: 0 promoted or nothing to promote, 1 check, hook or infrastructure, 2 wrong usage or refusal.
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { openRepository } from "./openRepository.mjs";
import { RepositoryError } from "./repositoryError.mjs";
import { ExecutionError } from "./execution/executionError.mjs";
import { linkInterruption } from "./execution/linkInterruption.mjs";
import { executionsFolder } from "./execution/executionsFolder.mjs";
import { PromotionFailure } from "./promotion/promotionFailure.mjs";
import { promoteExecution } from "./promotion/promoteExecution.mjs";
import { PromotionRejection } from "./promotion/promotionRejection.mjs";

const FAILURE_CODE = 1;
const REFUSAL_CODE = 2;
const USAGE = "Usage: node executor/promote.mjs <execution> <branch> [--mensagem <file>]";

function refuse(message) {
  console.error(message);
  process.exitCode = REFUSAL_CODE;
}

async function readMessage(filePath) {
  if (filePath === undefined) return undefined;
  try {
    return await readFile(filePath, "utf8");
  } catch (error) {
    throw new PromotionRejection(`${filePath}: could not read the message (${error.code ?? error.message})`, { cause: error });
  }
}

async function main() {
  let args;
  try {
    args = parseArgs({ allowPositionals: true, options: { mensagem: { type: "string" } } });
  } catch (error) {
    return refuse(`${error.message}\n${USAGE}`);
  }
  const [execucao, branch, ...extra] = args.positionals;
  if (!execucao || !branch || extra.length > 0) return refuse(USAGE);

  const controller = new AbortController();
  const detach = linkInterruption(controller);
  try {
    const { raizDoRepo, pastaTemporaria } = await openRepository();
    const result = await promoteExecution({
      raizDoRepo, pastaTemporaria, executionsFolder: executionsFolder(raizDoRepo), execucao, branch,
      mensagem: await readMessage(args.values.mensagem),
      avisar: (line) => console.log(line),
      sinal: controller.signal,
    });
    if (result.resultado === "nada-a-promover") {
      console.log(`Nothing to promote: ${branch} already has everything that execution ${execucao} delivered.`);
      return;
    }
    if (result.nota) console.log(`Attention, ${result.nota}`);
    console.log(`Promoted: ${branch} moved from ${result.de} to ${result.sha}. No push.`);
  } catch (error) {
    if (error instanceof PromotionRejection || error instanceof ExecutionError || error instanceof RepositoryError) {
      return refuse(`${error.name}: ${error.message}`);
    }
    console.error(`${error.name}: ${error.message}`);
    if (error instanceof PromotionFailure && error.stash) console.error(`State saved in stash ${error.stash}.`);
    process.exitCode = FAILURE_CODE;
  } finally {
    detach();
  }
}

await main();
