// Which parts of the wave cannot run because a part they depend on failed or got blocked (not ready and not pending).
// A dependency that is only pending (stopped by quota) does not block: the part waits, see partsDeferredByDependency. Pure function.

/**
 * @param {string[]} wave ids of the wave's parts
 * @param {{ id: string, dependeDe?: string[] }[]} planParts
 * @param {Map<string, string>} states current state of each part
 * @returns {{ id: string, motivo: string }[]}
 */
export function partsBlockedByDependency(wave, planParts, states) {
  const byId = new Map(planParts.map((parte) => [parte.id, parte]));
  const blocked = [];
  for (const id of wave) {
    const notReady = (byId.get(id).dependeDe ?? []).filter((dependency) => !["pronta", "pendente"].includes(states.get(dependency)));
    if (notReady.length > 0) {
      const list = notReady.map((dependency) => `"${dependency}" (${states.get(dependency)})`).join(", ");
      blocked.push({ id, motivo: `depends on ${list}, which did not become ready` });
    }
  }
  return blocked;
}
