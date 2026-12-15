// Hooks installed in the Claude outside Orca (the ones that run scripts from ~/.claude/hooks) apply to every account:
// each Orca profile has its own settings.json and does not inherit them on its own. Pure functions.

const textOf = (hook) => [hook?.command, ...(hook?.args ?? [])].join(" ").replaceAll("\\", "/").toLowerCase();

/** Does the hook run a script from the global hooks folder? */
export function isGlobal(hook, hooksFolder) {
  return textOf(hook).includes(hooksFolder.replaceAll("\\", "/").toLowerCase());
}

/** The global hooks of the source settings, per event, with the matcher of each one. */
export function globalHooksOf(settings, hooksFolder) {
  const found = [];
  for (const [event, groups] of Object.entries(settings?.hooks ?? {})) {
    for (const group of groups ?? []) {
      for (const hook of group.hooks ?? []) {
        if (isGlobal(hook, hooksFolder)) found.push({ event, matcher: group.matcher, hook });
      }
    }
  }
  return found;
}

const same = (a, b) => textOf(a) === textOf(b);

/**
 * Returns the profile's settings with the source's global hooks, without touching the others' (the Orca ones stay).
 * A global hook already there in another format (timeout, matcher) is replaced by the source's version; one that left
 * the source leaves the profile too, otherwise it would call a script that no longer exists.
 * @returns {{ settings: object, changed: boolean }}
 */
export function withGlobalHooks(settings, globals, hooksFolder) {
  const current = structuredClone(settings ?? {});
  let changed = false;

  const leftSource = (h) => isGlobal(h, hooksFolder) && !globals.some(({ hook }) => same(hook, h));
  for (const [event, groups] of Object.entries(current.hooks ?? {})) {
    if (!(groups ?? []).some((g) => (g.hooks ?? []).some(leftSource))) continue;
    for (const g of groups) g.hooks = (g.hooks ?? []).filter((h) => !leftSource(h));
    current.hooks[event] = groups.filter((g) => g.hooks.length > 0);
    if (current.hooks[event].length === 0) delete current.hooks[event];
    changed = true;
  }

  for (const { event, matcher, hook } of globals) {
    const groups = (current.hooks ??= {})[event] ??= [];
    const equal = groups.some(
      (g) => g.matcher === matcher && (g.hooks ?? []).some((h) => JSON.stringify(h) === JSON.stringify(hook)),
    );
    if (equal) continue;

    // Removes the old version of the same hook, if there is one, and puts the current one.
    for (const g of groups) g.hooks = (g.hooks ?? []).filter((h) => !same(h, hook));
    current.hooks[event] = groups.filter((g) => g.hooks.length > 0);
    current.hooks[event].push(matcher === undefined ? { hooks: [hook] } : { matcher, hooks: [hook] });
    changed = true;
  }
  return { settings: current, changed };
}
