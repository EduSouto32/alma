// A primeira tentativa de uma parte cujo worktree pode ser criado: sem pasta e sem branch. Um processo morto pode ter
// deixado um worktree sem registro, e o de uma tentativa anterior nunca é apagado nem reaproveitado.
import { existsSync } from "node:fs";
import { executarGit } from "./executarGit.mjs";
import { localDoWorktree } from "./localDoWorktree.mjs";

/** @returns {Promise<number>} */
export async function primeiraTentativaLivre({ raizDoRepo, execucao, parte, pastaTemporaria, aPartirDe = 1, git = executarGit }) {
  for (let tentativa = aPartirDe; ; tentativa++) {
    const { pasta, branch } = localDoWorktree({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa });
    if (existsSync(pasta)) continue;
    const existente = await git(["branch", "--list", branch], { cwd: raizDoRepo });
    if (existente.trim() === "") return tentativa;
  }
}
