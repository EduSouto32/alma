#!/usr/bin/env node
// node executor/resume.mjs <execution> [--refazer <part>]... [--seguir-no-limite]
// Continues an execution that stopped, with the plan it stored. Same exit codes as run.mjs:
// 0 all ready, 1 failed, blocked, was interrupted or had an infrastructure error, 3 stopped by the quota,
// 2 wrong usage or resume refused (execution already finished, no plan, plan that does not match the record).
import { parseArgs } from "node:util";
import { resumeExecution } from "./execution/resumeExecution.mjs";
import { buildAdapters } from "./buildAdapters.mjs";
import { recusar, runExecutorCommand } from "./runExecutorCommand.mjs";

const USAGE = "Usage: node executor/resume.mjs <execution> [--refazer <part>]... [--seguir-no-limite]";

async function main() {
  let args;
  try {
    args = parseArgs({
      allowPositionals: true,
      options: { refazer: { type: "string", multiple: true, default: [] }, "seguir-no-limite": { type: "boolean", default: false } },
    });
  } catch (error) {
    return recusar(`${error.message}\n${USAGE}`);
  }
  const [id, ...extra] = args.positionals;
  if (!id || extra.length > 0) return recusar(USAGE);

  await runExecutorCommand(({ raizDoRepo, pastaTemporaria, executionsFolder, sinal, avisar, aoTerminar }) =>
    resumeExecution({
      id,
      refazer: args.values.refazer,
      seguirNoLimite: args.values["seguir-no-limite"],
      raizDoRepo,
      pastaTemporaria,
      executionsFolder,
      montar: async (plano) => {
        const assembly = await buildAdapters({ plano });
        aoTerminar(assembly.limpar);
        for (const warning of assembly.avisos) avisar(`Warning: ${warning}`);
        return assembly;
      },
      sinal,
      avisar,
    }),
  );
}

await main();
