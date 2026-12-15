// Prepares a machine to follow the soul-agents. Runs once per machine (and again whenever you like; it breaks nothing):
//
//   node install.mjs
//
// Whatever was already in the way is not deleted: it goes to <name>.before-soul-agents-<date>-<time>. After that, the
// sync runs by itself at the start of every Claude session.
import { machineLocations } from "./standards/targets.mjs";
import { install } from "./standards/installation.mjs";

try {
  const args = process.argv.slice(2);
  if (args.length > 0) throw new Error(`takes no arguments (got ${args.join(" ")}); run only node install.mjs`);
  const locations = machineLocations();
  const { done, synchronization } = install(locations);
  console.log(done.length > 0 ? `\nsoul-agents installed from ${locations.soulAgents}:\n- ${done.join("\n- ")}` : `\nsoul-agents was already installed from ${locations.soulAgents}.`);
  if (synchronization.refusal) console.log(`\nStandards: ${synchronization.refusal}`);
  else if (synchronization.warnings.length > 0) console.log(`\nStandards synced:\n- ${synchronization.warnings.join("\n- ")}`);
} catch (error) {
  console.error(`\nThe installation stopped: ${error.message}`);
  process.exitCode = 1;
}
