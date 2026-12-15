#!/usr/bin/env node
// node executor/validate.mjs <plan.json>: checks the plan and shows the waves. Exits with 1 if the plan is not usable.

import { chooseExecutor } from "./execution/chooseExecutor.mjs";
import { readPlan } from "./plan/readPlan.mjs";
import { ROLES } from "./plan/roles.mjs";

const planPath = process.argv[2];
if (!planPath) {
  console.error("Usage: node executor/validate.mjs <plan.json>");
  process.exit(2);
}

const { plan, valid, errors, waves } = await readPlan(planPath);
if (!valid) {
  console.error(`Invalid plan (${errors.length} ${errors.length === 1 ? "error" : "errors"}):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

// The split of the plan, ignoring the quota and assuming every executor is available.
const available = Object.values(ROLES).flatMap(({ executor, backup }) => (backup ? [executor, backup] : [executor]));
const byId = new Map(plan.parts.map((part) => [part.id, part]));
console.log(`Valid plan: ${plan.parts.length} ${plan.parts.length === 1 ? "part" : "parts"} in ${waves.length} ${waves.length === 1 ? "wave" : "waves"}. Check: ${plan.check}`);
waves.forEach((wave, index) => {
  const labels = wave.map((id) => {
    const { executor } = chooseExecutor({ part: byId.get(id), parts: plan.parts, decision: null, available, stored: null });
    return `${id} (${executor})`;
  });
  console.log(`Wave ${index + 1}: ${labels.join(", ")}`);
});
