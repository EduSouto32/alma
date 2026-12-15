// Os arquivos em que a árvore commitada difere do candidato que o check provou (um hook reescreveu algo).
import { executarGit } from "../worktrees/executarGit.mjs";

/** @returns {Promise<string[]>} vazio quando as árvores são iguais */
export async function arquivosQueOHookMudou({ raizDoRepo, arvoreDoCandidato, arvoreCommitada, git = executarGit }) {
  if (arvoreDoCandidato === arvoreCommitada) return [];
  const saida = await git(["diff-tree", "-r", "--name-only", "-z", arvoreDoCandidato, arvoreCommitada], { cwd: raizDoRepo });
  return saida.split("\0").filter((caminho) => caminho !== "");
}
