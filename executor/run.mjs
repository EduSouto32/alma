#!/usr/bin/env node
// node executor/run.mjs <plan.json> [--base <ref>] [--seguir-no-limite]
// Runs the plan. Exit: 0 all ready, 1 failed, blocked, was interrupted or had an infrastructure error,
// 3 stopped by the quota, 2 wrong usage or plan refused.
import { parseArgs } from "node:util";
import { runPlan } from "./execution/runPlan.mjs";
import { buildAdapters } from "./buildAdapters.mjs";
import { readPlan } from "./plan/readPlan.mjs";
import { recusar, runExecutorCommand } from "./runExecutorCommand.mjs";

const USAGE = "Usage: node executor/run.mjs <plan.json> [--base <ref>] [--seguir-no-limite]";

async function main() {
  let args;
  try {
    args = parseArgs({
      allowPositionals: true,
      options: { base: { type: "string" }, "seguir-no-limite": { type: "boolean", default: false } },
    });
  } catch (error) {
    return recusar(`${error.message}\n${USAGE}`);
  }
  const [planPath, ...extra] = args.positionals;
  if (!planPath || extra.length > 0) return recusar(USAGE);

  const { plano, valido, erros } = await readPlan(planPath);
  if (!valido) return recusar(`Invalid plan:\n${erros.map((error) => `- ${error}`).join("\n")}`);

  await runExecutorCommand(async ({ raizDoRepo, pastaTemporaria, executionsFolder, sinal, avisar, aoTerminar }) => {
    const assembly = await buildAdapters({ plano });
    aoTerminar(assembly.limpar);
    for (const warning of assembly.avisos) avisar(`Warning: ${warning}`);
    return runPlan({
      plano,
      raizDoRepo,
      pastaTemporaria,
      executionsFolder,
      adaptadores: assembly.adaptadores,
      reviewer: assembly.reviewer,
      base: args.values.base,
      seguirNoLimite: args.values["seguir-no-limite"],
      sinal,
      avisar,
    });
  });
}

await main();
