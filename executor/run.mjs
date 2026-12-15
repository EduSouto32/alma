#!/usr/bin/env node
// node executor/run.mjs <plan.json> [--base <ref>] [--ignore-limit]
// Runs the plan. Exit: 0 all ready, 1 failed, blocked, was interrupted or had an infrastructure error,
// 3 stopped by the quota, 2 wrong usage or plan refused.
import { parseArgs } from "node:util";
import { runPlan } from "./execution/runPlan.mjs";
import { buildAdapters } from "./buildAdapters.mjs";
import { readPlan } from "./plan/readPlan.mjs";
import { refuse, runExecutorCommand } from "./runExecutorCommand.mjs";

const USAGE = "Usage: node executor/run.mjs <plan.json> [--base <ref>] [--ignore-limit]";

async function main() {
  let args;
  try {
    args = parseArgs({
      allowPositionals: true,
      options: { base: { type: "string" }, "ignore-limit": { type: "boolean", default: false } },
    });
  } catch (error) {
    return refuse(`${error.message}\n${USAGE}`);
  }
  const [planPath, ...extra] = args.positionals;
  if (!planPath || extra.length > 0) return refuse(USAGE);

  const { plan, valid, errors } = await readPlan(planPath);
  if (!valid) return refuse(`Invalid plan:\n${errors.map((error) => `- ${error}`).join("\n")}`);

  await runExecutorCommand(async ({ repoRoot, tempFolder, executionsFolder, signal, warn, onFinish }) => {
    const assembly = await buildAdapters({ plan });
    onFinish(assembly.clean);
    for (const warning of assembly.warnings) warn(`Warning: ${warning}`);
    return runPlan({
      plan,
      repoRoot,
      tempFolder,
      executionsFolder,
      adapters: assembly.adapters,
      reviewer: assembly.reviewer,
      base: args.values.base,
      ignoreLimit: args.values["ignore-limit"],
      signal,
      warn,
    });
  });
}

await main();
