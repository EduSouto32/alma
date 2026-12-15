// The backup name for something soul-agents moves out of the way or overwrites. Pure function: the clock and the disk come in as parameters.

/**
 * `<path>.before-soul-agents-<date>-<time>`, with a counter when that name already exists: two backups never collide,
 * not even when run twice in the same second.
 * @param {string} path  @param {Date} now  @param {(path: string) => boolean} exists
 */
export function backupName(path, now, exists) {
  const stamp = now.toISOString().slice(0, 19).replace("T", "-").replaceAll(":", "");
  const base = `${path}.before-soul-agents-${stamp}`;
  for (let counter = 1; ; counter++) {
    const name = counter === 1 ? base : `${base}-${counter}`;
    if (!exists(name)) return name;
  }
}
