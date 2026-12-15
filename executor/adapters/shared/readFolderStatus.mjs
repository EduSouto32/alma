// O `git status --porcelain=v1 -z` da pasta, com cada arquivo novo listado. É o leitor padrão de runOnAgy.
// O -z não escapa acentos nem espaços nos caminhos.
import { runGit } from "../../worktrees/runGit.mjs";

/** @param {string} pasta @returns {Promise<string>} */
export function readFolderStatus(pasta) {
  return runGit(["status", "--porcelain=v1", "-z", "--untracked-files=all"], { cwd: pasta });
}
