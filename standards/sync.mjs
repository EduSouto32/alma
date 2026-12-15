// Keeps the soul-agents standard (the CLAUDE.md of this repository) in every AI agent and every Claude account.
// Runs by itself when a Claude session starts; it can also be run by hand: node <soul-agents>/standards/sync.mjs
// Silent when everything is right; when something changes, it says what in one line per item.
import { machineLocations } from "./targets.mjs";
import { synchronize } from "./synchronization.mjs";

const locations = machineLocations();
try {
  const { refusal, warnings } = synchronize(locations);
  if (refusal) console.log(`Standards: ${refusal}`);
  else if (warnings.length > 0) console.log(`Standards synced:\n- ${warnings.join("\n- ")}`);
} catch (error) {
  // Never brings the session down: warns and carries on.
  console.log(`Standards: the sync failed (${error.message}). Run node ${locations.script} to see why.`);
}
