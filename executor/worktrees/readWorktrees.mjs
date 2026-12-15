// Lê a saída de `git worktree list --porcelain`. Função pura.

/**
 * @param {string} texto
 * @returns {{ pasta: string, head: string|null, branch: string|null, destacado: boolean, bare: boolean }[]}
 */
export function readWorktrees(texto) {
  return texto
    .split(/\r?\n\r?\n/)
    .map((bloco) => bloco.split(/\r?\n/).filter(Boolean))
    .filter((linhas) => linhas.length > 0)
    .map((linhas) => {
      const worktree = { pasta: "", head: null, branch: null, destacado: false, bare: false };
      for (const linha of linhas) {
        if (linha.startsWith("worktree ")) worktree.pasta = linha.slice("worktree ".length);
        else if (linha.startsWith("HEAD ")) worktree.head = linha.slice("HEAD ".length);
        else if (linha.startsWith("branch ")) worktree.branch = linha.slice("branch ".length).replace(/^refs\/heads\//, "");
        else if (linha === "detached") worktree.destacado = true;
        else if (linha === "bare") worktree.bare = true;
      }
      return worktree;
    })
    .filter((worktree) => worktree.pasta !== "");
}
