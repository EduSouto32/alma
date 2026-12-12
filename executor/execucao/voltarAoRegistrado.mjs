// Devolve o worktree da parte ao commit registrado: tira o que o check ou um processo deixou, para não entrar no commit
// da correção nem dar "fora do escopo". Só no worktree da parte; `clean` sem -x, então o que o .gitignore cobre fica.
import { executarGit, PRAZO_LONGO_EM_MS } from "../worktrees/executarGit.mjs";

export async function voltarAoRegistrado({ pasta, sha }) {
  await executarGit(["reset", "--hard", "--quiet", sha], { cwd: pasta, prazoEmMs: PRAZO_LONGO_EM_MS });
  await executarGit(["clean", "-fd", "--quiet"], { cwd: pasta, prazoEmMs: PRAZO_LONGO_EM_MS });
}
