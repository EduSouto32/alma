// Splits the output of `git status --porcelain --ignored` into real changes and ignored files ("!!"). Pure function.

/** @returns {{ mudancas: string[], ignorados: string[] }} mudancas with the code ("?? x"); ignorados with the path only */
export function readStatus(text) {
  const mudancas = [];
  const ignorados = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === "") continue;
    if (line.startsWith("!! ")) ignorados.push(line.slice(3));
    else mudancas.push(line);
  }
  return { mudancas, ignorados };
}
