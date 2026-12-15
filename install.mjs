// Prepares a machine to follow the soul-agents. Runs once per machine (and again whenever you like; it breaks nothing):
//
//   node install.mjs
//
// Whatever was already in the way is not deleted: it goes to <name>.before-soul-agents-<date>-<time>. After that, the
// sync runs by itself at the start of every Claude session.
import { machineLocations } from "./standards/targets.mjs";
import { instalar } from "./standards/installation.mjs";

try {
  const args = process.argv.slice(2);
  if (args.length > 0) throw new Error(`takes no arguments (got ${args.join(" ")}); run only node install.mjs`);
  const locations = machineLocations();
  const { feito, sincronizacao } = instalar(locations);
  console.log(feito.length > 0 ? `\nsoul-agents installed from ${locations.soulAgents}:\n- ${feito.join("\n- ")}` : `\nsoul-agents was already installed from ${locations.soulAgents}.`);
  if (sincronizacao.recusa) console.log(`\nStandards: ${sincronizacao.recusa}`);
  else if (sincronizacao.avisos.length > 0) console.log(`\nStandards synced:\n- ${sincronizacao.avisos.join("\n- ")}`);
} catch (error) {
  console.error(`\nThe installation stopped: ${error.message}`);
  process.exitCode = 1;
}
