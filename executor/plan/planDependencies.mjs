// The order between the parts: cycles, who comes before whom, and the waves. Pure functions over parts already with valid ids and dependeDe.

/**
 * A cycle in dependeDe, as a list of ids (the first one repeats at the end), or null.
 * @param {{ id: string, dependeDe: string[] }[]} parts
 * @returns {string[] | null}
 */
export function findCycle(parts) {
  const byId = new Map(parts.map((part) => [part.id, part]));
  const state = new Map(); // absent: not seen; 1: on the current path; 2: resolved
  const currentPath = [];

  function visit(id) {
    if (state.get(id) === 2) return null;
    if (state.get(id) === 1) return [...currentPath.slice(currentPath.indexOf(id)), id];
    state.set(id, 1);
    currentPath.push(id);
    for (const dependency of byId.get(id)?.dependeDe ?? []) {
      const cycle = visit(dependency);
      if (cycle) return cycle;
    }
    currentPath.pop();
    state.set(id, 2);
    return null;
  }

  for (const part of parts) {
    const cycle = visit(part.id);
    if (cycle) return cycle;
  }
  return null;
}

/**
 * For each part, all the ones that must finish before it (direct and indirect). Requires a plan without cycles.
 * @returns {Map<string, Set<string>>}
 */
export function antecessores(parts) {
  const byId = new Map(parts.map((part) => [part.id, part]));
  const result = new Map();

  function ancestorsOf(id) {
    if (result.has(id)) return result.get(id);
    const set = new Set();
    for (const dependency of byId.get(id).dependeDe) {
      set.add(dependency);
      for (const ancestor of ancestorsOf(dependency)) set.add(ancestor);
    }
    result.set(id, set);
    return set;
  }

  for (const part of parts) ancestorsOf(part.id);
  return result;
}

/** Neither of the two needs to wait for the other: they can run at the same time. */
export function canRunTogether(a, b, ancestorsMap) {
  return a !== b && !ancestorsMap.get(a).has(b) && !ancestorsMap.get(b).has(a);
}

/**
 * The waves: each part enters the first wave after all the ones it waits for.
 * Within a wave, the order in which the parts were written. Requires a plan without cycles.
 * @returns {string[][]}
 */
export function planWaves(parts) {
  const byId = new Map(parts.map((part) => [part.id, part]));
  const level = new Map();

  function levelOf(id) {
    if (level.has(id)) return level.get(id);
    const value = Math.max(-1, ...byId.get(id).dependeDe.map(levelOf)) + 1;
    level.set(id, value);
    return value;
  }

  const waves = [];
  for (const part of parts) {
    const index = levelOf(part.id);
    (waves[index] ??= []).push(part.id);
  }
  return waves;
}
