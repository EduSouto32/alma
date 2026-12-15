// Which parts of the wave wait because a part they depend on is pending (stopped by quota), and on which one. Pure function.

/**
 * @param {string[]} ids candidate parts, already without the blocked ones
 * @param {{ id: string, dependeDe?: string[] }[]} planParts
 * @param {Map<string, string>} states current state of each part
 * @returns {{ id: string, motivo: string }[]}
 */
export function partsDeferredByDependency(ids, planParts, states) {
  const byId = new Map(planParts.map((parte) => [parte.id, parte]));
  const deferred = [];
  for (const id of ids) {
    const pending = (byId.get(id).dependeDe ?? []).filter((dependency) => states.get(dependency) === "pendente");
    if (pending.length > 0) {
      deferred.push({ id, motivo: `waits for ${pending.map((dependency) => `"${dependency}"`).join(", ")}, pending because of the quota` });
    }
  }
  return deferred;
}
