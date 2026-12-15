// Keeps the soul-agents standard (the CLAUDE.md of this repository) in every AI agent and every Claude account.
// Runs by itself when a Claude session starts; it can also be run by hand: node <soul-agents>/standards/sync.mjs
// Silent when everything is right; when something changes, it says what in one line per item.
import { machineLocations } from "./targets.mjs";
import { sincronizar } from "./synchronization.mjs";

const locations = machineLocations();
try {
  const { recusa, avisos } = sincronizar(locations);
  if (recusa) console.log(`Standards: ${recusa}`);
  else if (avisos.length > 0) console.log(`Standards synced:\n- ${avisos.join("\n- ")}`);
} catch (error) {
  // Never brings the session down: warns and carries on.
  console.log(`Standards: the sync failed (${error.message}). Run node ${locations.script} to see why.`);
}
