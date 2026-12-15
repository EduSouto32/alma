// MEMORY.md is the memory index: one line per fact. Merging two indexes means joining the lines without duplicating them.

const normalized = (line) => line.trim();

/**
 * Keeps the `current` index as it is and appends, in order, the lines of `arrived` that it does not have yet.
 * Blank lines of `arrived` are not added. Pure function.
 * @param {string} current  @param {string} arrived
 * @returns {string} the merged index (equal to `current` when nothing was missing)
 */
export function mergeIndex(current, arrived) {
  const alreadyHas = new Set(current.split(/\r?\n/).map(normalized));
  const missing = [];
  for (const line of arrived.split(/\r?\n/)) {
    const key = normalized(line);
    if (key === "" || alreadyHas.has(key)) continue;
    alreadyHas.add(key);
    missing.push(line.trimEnd());
  }
  if (missing.length === 0) return current;
  const base = current === "" || current.endsWith("\n") ? current : `${current}\n`;
  return `${base}${missing.join("\n")}\n`;
}

/**
 * Appends to the index the line of a file that arrived as a conflict: the line of the original with the link replaced and
 * " (conflito)" at the end (the description is reused); without a line for the original, a simple line. Pure function.
 * @param {string} index  @param {string} original the path of the original in the index  @param {string} conflict
 */
export function withConflictLine(index, original, conflict) {
  const target = `(${original})`;
  const originalLine = index.split(/\r?\n/).find((line) => line.includes(target));
  const newLine = originalLine
    ? `${originalLine.trimEnd().replace(target, `(${conflict})`)} (conflito)`
    : `- [${conflict}](${conflict}) (conflito)`;
  return mergeIndex(index, newLine);
}
