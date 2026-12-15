// Runs the plan's check on the candidate, in its own worktree. Red keeps the worktree and throws.
import { describeCheckFailure } from "../execution/describeCheckFailure.mjs";
import { CHECK_TIMEOUT_MS, runCheck as runCheckDefault } from "../execution/runCheck.mjs";
import { createWorktree } from "../worktrees/createWorktree.mjs";
import { SOUL_AGENTS_IDENTITY } from "../worktrees/soulAgentsIdentity.mjs";
import { runGit, LONG_TIMEOUT_MS } from "../worktrees/runGit.mjs";
import { firstFreeAttempt } from "../worktrees/firstFreeAttempt.mjs";
import { PromotionFailure } from "./promotionFailure.mjs";

/** An id the plan does not use, so the check's worktree does not match any part's. */
function checkWorktreeId(partIds) {
  let id = "check-promocao";
  while (partIds.includes(id)) id += "-x";
  return id;
}

/** The candidate is disposable (its tree goes to the real commit): the clean worktree and the temporary branch are removed. Never throws. */
async function removeCheckWorktree({ raizDoRepo, pasta, branch, candidato, git }) {
  try {
    await git(["worktree", "remove", pasta], { cwd: raizDoRepo, prazoEmMs: LONG_TIMEOUT_MS });
    await git(["update-ref", "-d", `refs/heads/${branch}`, candidato], { cwd: raizDoRepo });
    return null;
  } catch (error) {
    return `check worktree kept in ${pasta}: ${error.message}`;
  }
}

/**
 * @returns {Promise<{ nota: string | null }>}
 * @throws {PromotionFailure} red check or error while setting up the worktree
 */
export async function verifyCandidate({
  raizDoRepo, execucao, head, arvore, check, pastaTemporaria, log, idsDasPartes,
  prazoEmMs = CHECK_TIMEOUT_MS, sinal, runCheck = runCheckDefault, git = runGit,
}) {
  const parte = checkWorktreeId(idsDasPartes);
  const candidato = (await git([...SOUL_AGENTS_IDENTITY, "commit-tree", arvore, "-p", head, "-m", `promotion candidate of ${execucao}`], { cwd: raizDoRepo })).trim();
  let pasta = null;
  let branch = null;
  try {
    const tentativa = await firstFreeAttempt({ raizDoRepo, execucao, parte, pastaTemporaria });
    ({ pasta, branch } = await createWorktree({ raizDoRepo, execucao, parte, pastaTemporaria, tentativa, base: candidato }));
    const result = await runCheck({ comando: check, cwd: pasta, log, prazoEmMs, sinal });
    if (result.abortado || result.codigo !== 0 || result.prazoEsgotado) {
      throw new PromotionFailure(`${describeCheckFailure(result, log, prazoEmMs)}; check worktree kept in ${pasta}`, { interrompida: result.abortado === true });
    }
  } catch (error) {
    if (error instanceof PromotionFailure) throw error;
    throw new PromotionFailure(`could not run the candidate's check${pasta ? ` (worktree at ${pasta})` : ""}: ${error.message}`, { cause: error });
  }
  return { nota: await removeCheckWorktree({ raizDoRepo, pasta, branch, candidato, git }) };
}
