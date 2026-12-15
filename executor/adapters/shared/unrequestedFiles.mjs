// Compares the `git status --porcelain=v1 -z` from before and after a read-mode run and returns the paths that changed. Pure function.
// Rename and copy ("R  new\0old") count both sides.
// Limit: a file already modified before and modified again keeps the same status line and does not appear.

/** @returns {{ chave: string, caminhos: string[] }[]} */
function readEntries(text) {
  const fields = text.split("\0");
  const entries = [];
  for (let i = 0; i < fields.length; i++) {
    const field = fields[i];
    if (field === "") continue;
    const caminhos = [field.slice(3)];
    if (/[RC]/.test(field.slice(0, 2)) && fields[i + 1]) caminhos.push(fields[++i]);
    entries.push({ chave: `${field.slice(0, 2)}\0${caminhos.join("\0")}`, caminhos });
  }
  return entries;
}

/** @param {string} before @param {string} after @returns {string[]} paths, without repetition, in order */
export function unrequestedFiles(before, after) {
  const entriesBefore = readEntries(before);
  const entriesAfter = readEntries(after);
  const keysBefore = new Set(entriesBefore.map((e) => e.chave));
  const keysAfter = new Set(entriesAfter.map((e) => e.chave));
  const changed = [
    ...entriesAfter.filter((e) => !keysBefore.has(e.chave)),
    ...entriesBefore.filter((e) => !keysAfter.has(e.chave)),
  ];
  return [...new Set(changed.flatMap((e) => e.caminhos))];
}
