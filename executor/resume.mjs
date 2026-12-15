#!/usr/bin/env node
// node executor/resume.mjs <execution> [--redo <part>]... [--ignore-limit]
// Continues an execution that stopped, with the plan it stored. Same exit codes as run.mjs:
// 0 all ready, 1 failed, blocked, was interrupted or had an infrastructure error, 3 stopped by the quota,
// 2 wrong usage or resume refused (execution already finished, no plan, plan that does not match the record).
import { parseArgs } from "node:util";
import { resumeExecution } from "./execution/resumeExecution.mjs";
import { buildAdapters } from "./buildAdapters.mjs";
import { refuse, runExecutorCommand } from "./runExecutorCommand.mjs";

const USAGE = "Usage: node executor/resume.mjs <execution> [--redo <part>]... [--ignore-limit]";

async function main() {
  let args;
  try {
    args = parseArgs({
      allowPositionals: true,
      options: { redo: { type: "string", multiple: true, default: [] }, "ignore-limit": { type: "boolean", default: false } },
    });
  } catch (error) {
    return refuse(`${error.message}\n${USAGE}`);
  }
  const [id, ...extra] = args.positionals;
  if (!id || extra.length > 0) return refuse(USAGE);

  await runExecutorCommand(({ repoRoot, tempFolder, executionsFolder, signal, warn, onFinish }) =>
    resumeExecution({
      id,
      redo: args.values.redo,
      ignoreLimit: args.values["ignore-limit"],
      repoRoot,
      tempFolder,
      executionsFolder,
      mount: async (plan) => {
        const assembly = await buildAdapters({ plan });
        onFinish(assembly.clean);
        for (const warning of assembly.warnings) warn(`Warning: ${warning}`);
        return assembly;
      },
      signal,
      warn,
    }),
  );
}

await main();
