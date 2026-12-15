// The hook that runs the synchronization when a Claude session starts. Pure function over settings.json.

/** The hook command; `standards/sync.mjs` in the path is what identifies ours among the others. */
export function hookFor(script) {
  return { type: "command", command: "node", args: [script.replaceAll("\\", "/")], timeout: 30 };
}

// The script's earlier paths, so a hook installed by an older version is replaced instead of duplicated.
const SCRIPT_PATHS = ["standards/sync.mjs", "standards/sincronizar.mjs", "padroes/sincronizar.mjs"];
const isOurs = (hook) =>
  [hook?.command, ...(hook?.args ?? [])].some((part) => SCRIPT_PATHS.some((path) => String(part).replaceAll("\\", "/").includes(path)));

/**
 * Returns the settings with the hook on SessionStart, without touching the others' hooks (the Orca ones stay). Ours pointing
 * somewhere else (soul-agents moved folder, or the version from before soul-agents) is replaced by the right one.
 * @returns {{ settings: object, changed: boolean }}
 */
export function withStartHook(settings, script) {
  const current = settings ?? {};
  const right = hookFor(script);
  const groups = current.hooks?.SessionStart ?? [];
  const equalToRight = (hook) => JSON.stringify(hook) === JSON.stringify(right);

  const ours = groups.flatMap((group) => (group.hooks ?? []).filter(isOurs));
  if (ours.length === 1 && equalToRight(ours[0])) return { settings: current, changed: false };

  const withoutOurs = groups
    .map((group) => ({ ...group, hooks: (group.hooks ?? []).filter((hook) => !isOurs(hook)) }))
    .filter((group) => group.hooks.length > 0);
  return {
    settings: { ...current, hooks: { ...current.hooks, SessionStart: [...withoutOurs, { hooks: [right] }] } },
    changed: true,
  };
}
