// A primeira tentativa de uma parte cujo worktree pode ser criado: sem pasta e sem branch. Um processo morto pode ter
// deixado um worktree sem registro, e o de uma tentativa anterior nunca é apagado nem reaproveitado.
import { existsSync } from "node:fs";
import { runGit } from "./runGit.mjs";
import { worktreeLocation } from "./worktreeLocation.mjs";

/** @returns {Promise<number>} */
export async function firstFreeAttempt({ raizDoRepo, execucao, parte, pastaTemporaria, aPartirDe = 1, git = runGit }) {
  for (let tentativa = aPartirDe; ; tentativa++) {
    const { pasta, branch } = worktreeLocation({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa });
    if (existsSync(pasta)) continue;
    const existente = await git(["branch", "--list", branch], { cwd: raizDoRepo });
    if (existente.trim() === "") return tentativa;
  }
}
