// Devolve o worktree da parte ao commit registrado: tira o que o check ou um processo deixou, para não entrar no commit
// da correção nem dar "fora do escopo". Só no worktree da parte; `clean` sem -x, então o que o .gitignore cobre fica.
import { runGit, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";

export async function revertToRecorded({ pasta, sha }) {
  await runGit(["reset", "--hard", "--quiet", sha], { cwd: pasta, prazoEmMs: LONG_TIMEOUT_MS });
  await runGit(["clean", "-fd", "--quiet"], { cwd: pasta, prazoEmMs: LONG_TIMEOUT_MS });
}
