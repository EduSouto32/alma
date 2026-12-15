// Roda o check do plano sobre o candidato, num worktree próprio. Vermelho mantém o worktree e lança.
import { describeCheckFailure } from "../execution/describeCheckFailure.mjs";
import { CHECK_TIMEOUT_MS, runCheck as rodarCheckPadrao } from "../execution/runCheck.mjs";
import { createWorktree } from "../worktrees/createWorktree.mjs";
import { SOUL_AGENTS_IDENTITY } from "../worktrees/soulAgentsIdentity.mjs";
import { runGit, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";
import { firstFreeAttempt } from "../worktrees/firstFreeAttempt.mjs";
import { PromotionFailure } from "./promotionFailure.mjs";

/** Um id que o plano não usa, para o worktree do check não bater com o de nenhuma parte. */
function idDoWorktreeDoCheck(idsDasPartes) {
  let id = "check-promocao";
  while (idsDasPartes.includes(id)) id += "-x";
  return id;
}

/** O candidato é descartável (a árvore dele vai para o commit real): sai o worktree limpo e a branch temporária. Nunca lança. */
async function removerWorktreeDoCheck({ raizDoRepo, pasta, branch, candidato, git }) {
  try {
    await git(["worktree", "remove", pasta], { cwd: raizDoRepo, prazoEmMs: LONG_TIMEOUT_MS });
    await git(["update-ref", "-d", `refs/heads/${branch}`, candidato], { cwd: raizDoRepo });
    return null;
  } catch (erro) {
    return `worktree do check mantido em ${pasta}: ${erro.message}`;
  }
}

/**
 * @returns {Promise<{ nota: string | null }>}
 * @throws {PromotionFailure} check vermelho ou erro ao montar o worktree
 */
export async function verifyCandidate({
  raizDoRepo, execucao, head, arvore, check, pastaTemporaria, log, idsDasPartes,
  prazoEmMs = CHECK_TIMEOUT_MS, sinal, runCheck = rodarCheckPadrao, git = runGit,
}) {
  const parte = idDoWorktreeDoCheck(idsDasPartes);
  const candidato = (await git([...SOUL_AGENTS_IDENTITY, "commit-tree", arvore, "-p", head, "-m", `candidato da promoção de ${execucao}`], { cwd: raizDoRepo })).trim();
  let pasta = null;
  let branch = null;
  try {
    const tentativa = await firstFreeAttempt({ raizDoRepo, execucao, parte, pastaTemporaria });
    ({ pasta, branch } = await createWorktree({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa, base: candidato }));
    const resultado = await runCheck({ comando: check, cwd: pasta, log, prazoEmMs, sinal });
    if (resultado.abortado || resultado.codigo !== 0 || resultado.prazoEsgotado) {
      throw new PromotionFailure(`${describeCheckFailure(resultado, log, prazoEmMs)}; worktree do check mantido em ${pasta}`, { interrompida: resultado.abortado === true });
    }
  } catch (erro) {
    if (erro instanceof PromotionFailure) throw erro;
    throw new PromotionFailure(`não deu para rodar o check do candidato${pasta ? ` (worktree em ${pasta})` : ""}: ${erro.message}`, { cause: erro });
  }
  return { nota: await removerWorktreeDoCheck({ raizDoRepo, pasta, branch, candidato, git }) };
}
