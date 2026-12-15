// The changes from the output of `git diff --raw -z --no-renames`: path and old and new modes. Pure function.
// Without renames, each entry is ":<old mode> <new mode> <old sha> <new sha> <status>\0<path>\0".

/** @returns {{ caminho: string, modoAntigo: string, modoNovo: string }[]} */
export function readDiffChanges(output) {
  const fields = output.split("\0");
  const changes = [];
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const header = fields[i];
    if (!header.startsWith(":")) continue;
    const [modoAntigo, modoNovo] = header.slice(1).split(" ");
    changes.push({ caminho: fields[i + 1], modoAntigo, modoNovo });
  }
  return changes;
}
