// Splits the output of `git status --porcelain --ignored` into real changes and ignored files ("!!"). Pure function.

/** @returns {{ changes: string[], ignored: string[] }} changes with the code ("?? x"); ignored with the path only */
export function readStatus(text) {
  const changes = [];
  const ignored = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === "") continue;
    if (line.startsWith("!! ")) ignored.push(line.slice(3));
    else changes.push(line);
  }
  return { changes, ignored };
}
