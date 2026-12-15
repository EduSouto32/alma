// Which parts of the wave wait because a part they depend on is pending (stopped by quota), and on which one. Pure function.

/**
 * @param {string[]} ids candidate parts, already without the blocked ones
 * @param {{ id: string, dependsOn?: string[] }[]} planParts
 * @param {Map<string, string>} states current state of each part
 * @returns {{ id: string, reason: string }[]}
 */
export function partsDeferredByDependency(ids, planParts, states) {
  const byId = new Map(planParts.map((part) => [part.id, part]));
  const deferred = [];
  for (const id of ids) {
    const pending = (byId.get(id).dependsOn ?? []).filter((dependency) => states.get(dependency) === "pending");
    if (pending.length > 0) {
      deferred.push({ id, reason: `waits for ${pending.map((dependency) => `"${dependency}"`).join(", ")}, pending because of the quota` });
    }
  }
  return deferred;
}
