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

const { plano, valido, erros, ondas } = await readPlan(planPath);
if (!valido) {
  console.error(`Invalid plan (${erros.length} ${erros.length === 1 ? "error" : "errors"}):`);
  for (const error of erros) console.error(`- ${error}`);
  process.exit(1);
}

// The split of the plan, ignoring the quota and assuming every executor is available.
const disponiveis = Object.values(ROLES).flatMap(({ executor, reserva }) => (reserva ? [executor, reserva] : [executor]));
const byId = new Map(plano.partes.map((part) => [part.id, part]));
console.log(`Valid plan: ${plano.partes.length} ${plano.partes.length === 1 ? "part" : "parts"} in ${ondas.length} ${ondas.length === 1 ? "wave" : "waves"}. Check: ${plano.check}`);
ondas.forEach((wave, index) => {
  const labels = wave.map((id) => {
    const { executor } = chooseExecutor({ parte: byId.get(id), partes: plano.partes, decisao: null, disponiveis, gravado: null });
    return `${id} (${executor})`;
  });
  console.log(`Wave ${index + 1}: ${labels.join(", ")}`);
});
