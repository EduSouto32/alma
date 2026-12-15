// Os arquivos em que a árvore commitada difere do candidato que o check provou (um hook reescreveu algo).
import { runGit } from "../worktrees/runGit.mjs";

/** @returns {Promise<string[]>} vazio quando as árvores são iguais */
export async function filesChangedByHook({ raizDoRepo, arvoreDoCandidato, arvoreCommitada, git = runGit }) {
  if (arvoreDoCandidato === arvoreCommitada) return [];
  const saida = await git(["diff-tree", "-r", "--name-only", "-z", arvoreDoCandidato, arvoreCommitada], { cwd: raizDoRepo });
  return saida.split("\0").filter((caminho) => caminho !== "");
}
