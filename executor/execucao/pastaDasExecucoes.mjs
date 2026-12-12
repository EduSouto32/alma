// Onde moram as execuções de um repositório: <pai>/<repo>.execucoes, irmã de <repo>.worktrees. Função pura.
import path from "node:path";

/** @param {string} raizDoRepo */
export function pastaDasExecucoes(raizDoRepo) {
  const raiz = path.resolve(raizDoRepo);
  return path.join(path.dirname(raiz), `${path.basename(raiz)}.execucoes`);
}
