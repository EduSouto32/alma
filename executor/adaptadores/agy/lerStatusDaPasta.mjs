// O `git status --porcelain=v1 -z` da pasta, com cada arquivo novo listado. É o leitor padrão de rodarNoAgy.
// O -z não escapa acentos nem espaços nos caminhos.
import { executarGit } from "../../worktrees/executarGit.mjs";

/** @param {string} pasta @returns {Promise<string>} */
export function lerStatusDaPasta(pasta) {
  return executarGit(["status", "--porcelain=v1", "-z", "--untracked-files=all"], { cwd: pasta });
}
