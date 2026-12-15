// Desfaz a tentativa de commit na árvore do dono sem perder nada: guarda o estado (stash create + store) e só então
// reset --hard para o HEAD conferido. Se o HEAD mudou, não desfaz nada.
import { SOUL_AGENTS_IDENTITY } from "../worktrees/soulAgentsIdentity.mjs";
import { runGit, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";
import { readTreeChanges } from "./checkOwnerTree.mjs";

/**
 * @returns {Promise<{ desfeito: boolean, stash: string | null, nota: string }>}
 * @throws {Error} com `stash` na propriedade quando o estado já tinha sido guardado e o reset falhou
 */
export async function undoPromotion({ raizDoRepo, headConferido, mensagemDoStash, git = runGit }) {
  const headAtual = (await git(["rev-parse", "--verify", "HEAD^{commit}"], { cwd: raizDoRepo })).trim();
  if (headAtual !== headConferido) {
    return { desfeito: false, stash: null, nota: `o HEAD mudou de ${headConferido} para ${headAtual}; nada foi desfeito, confira a árvore à mão` };
  }
  const stash = (await git([...SOUL_AGENTS_IDENTITY, "stash", "create", mensagemDoStash], { cwd: raizDoRepo, prazoEmMs: LONG_TIMEOUT_MS })).trim() || null;
  try {
    if (stash) await git([...SOUL_AGENTS_IDENTITY, "stash", "store", "-m", mensagemDoStash, stash], { cwd: raizDoRepo });
    await git(["reset", "--hard", headConferido], { cwd: raizDoRepo, prazoEmMs: LONG_TIMEOUT_MS });
  } catch (erro) {
    erro.stash = stash;
    throw erro;
  }
  const restos = await readTreeChanges(git, raizDoRepo);
  const aviso = restos.length > 0 ? `; sobraram arquivos que o hook criou:\n${restos.join("\n")}` : "";
  return { desfeito: true, stash, nota: `a árvore voltou para ${headConferido}${stash ? `; o estado anterior está no stash ${stash}` : ""}${aviso}` };
}
