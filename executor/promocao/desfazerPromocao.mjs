// Desfaz a tentativa de commit na árvore do dono sem perder nada: guarda o estado (stash create + store) e só então
// reset --hard para o HEAD conferido. Se o HEAD mudou, não desfaz nada.
import { IDENTIDADE_DA_ALMA } from "../worktrees/identidadeDaAlma.mjs";
import { executarGit, PRAZO_LONGO_EM_MS } from "../worktrees/executarGit.mjs";
import { lerMudancasDaArvore } from "./conferirArvoreDoDono.mjs";

/**
 * @returns {Promise<{ desfeito: boolean, stash: string | null, nota: string }>}
 * @throws {Error} com `stash` na propriedade quando o estado já tinha sido guardado e o reset falhou
 */
export async function desfazerPromocao({ raizDoRepo, headConferido, mensagemDoStash, git = executarGit }) {
  const headAtual = (await git(["rev-parse", "--verify", "HEAD^{commit}"], { cwd: raizDoRepo })).trim();
  if (headAtual !== headConferido) {
    return { desfeito: false, stash: null, nota: `o HEAD mudou de ${headConferido} para ${headAtual}; nada foi desfeito, confira a árvore à mão` };
  }
  const stash = (await git([...IDENTIDADE_DA_ALMA, "stash", "create", mensagemDoStash], { cwd: raizDoRepo, prazoEmMs: PRAZO_LONGO_EM_MS })).trim() || null;
  try {
    if (stash) await git([...IDENTIDADE_DA_ALMA, "stash", "store", "-m", mensagemDoStash, stash], { cwd: raizDoRepo });
    await git(["reset", "--hard", headConferido], { cwd: raizDoRepo, prazoEmMs: PRAZO_LONGO_EM_MS });
  } catch (erro) {
    erro.stash = stash;
    throw erro;
  }
  const restos = await lerMudancasDaArvore(git, raizDoRepo);
  const aviso = restos.length > 0 ? `; sobraram arquivos que o hook criou:\n${restos.join("\n")}` : "";
  return { desfeito: true, stash, nota: `a árvore voltou para ${headConferido}${stash ? `; o estado anterior está no stash ${stash}` : ""}${aviso}` };
}
