// The promotion commit, in the owner's tree, where their hooks really run (never --no-verify).
// read-tree -m -u HEAD <tree> brings the index and the files to the candidate; any failure is undone via undoPromotion,
// except when the death of git (deadline, interruption) was not confirmed: then nothing is undone, because a live hook may exist.
import { runGit } from "../worktrees/runGit.mjs";
import { filesThatWouldBeOverwritten } from "./filesThatWouldBeOverwritten.mjs";
import { checkOwnerTree } from "./checkOwnerTree.mjs";
import { undoPromotion } from "./undoPromotion.mjs";
import { PromotionFailure } from "./promotionFailure.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";
import { runOwnerGit as runOwnerGitDefault } from "./runOwnerGit.mjs";

const LOCK_HINT = "if git complains about .git/index.lock and no git is running, delete that file";

async function failWithUndo({ git, raizDoRepo, headConferido, execucao, motivo, cause, interrompida = false }) {
  try {
    const { desfeito: undone, stash, nota: note } = await undoPromotion({ raizDoRepo, headConferido, mensagemDoStash: `soul-agents: state before undoing the promotion of ${execucao}`, git });
    return new PromotionFailure(`${motivo}; ${note}`, { stash, arvoreSuja: !undone, interrompida, cause });
  } catch (error) {
    return new PromotionFailure(
      `${motivo}; and undoing failed (${error.message})${error.stash ? `; the state is in stash ${error.stash}` : ""}; check the tree by hand (${LOCK_HINT})`,
      { stash: error.stash ?? null, arvoreSuja: true, interrompida, cause },
    );
  }
}

/**
 * @param {{ aoComecar?: () => Promise<void> }} dados `aoComecar` runs right before the read-tree (it is where the record marks the promotion as in progress)
 * @returns {Promise<{ sha: string, arvore: string }>} the commit made and its tree (a hook may have changed it)
 * @throws {PromotionRejection} HEAD or status changed since the check, or an untracked file would be overwritten: nothing was touched
 * @throws {PromotionFailure} interruption, hook, commit or infrastructure; already undone when safe (`arvoreSuja` says when it is not)
 */
export async function commitInOwnerTree({
  raizDoRepo, branch, headConferido, arvore, arquivoDaMensagem, log, execucao, prazoEmMs, sinal, aoComecar = async () => {},
  git = runGit, runOwnerGit = runOwnerGitDefault,
}) {
  const current = await checkOwnerTree({ raizDoRepo, branch, git });
  if (current !== headConferido) throw new PromotionRejection(`the HEAD of ${branch} changed from ${headConferido} to ${current} during the promotion; nothing was changed`);
  const overwritten = await filesThatWouldBeOverwritten({ raizDoRepo, head: headConferido, arvore, git });
  if (overwritten.length > 0) {
    throw new PromotionRejection(`the promotion would overwrite files that exist here without being tracked (maybe ignored by .gitignore); move them before promoting:\n${overwritten.join("\n")}`);
  }
  if (sinal?.aborted) throw new PromotionFailure("interrupted before touching the tree; nothing was changed", { interrompida: true });

  await aoComecar();
  try {
    await git(["read-tree", "-m", "-u", headConferido, arvore], { cwd: raizDoRepo });
  } catch (error) {
    throw await failWithUndo({ git, raizDoRepo, headConferido, execucao, motivo: `read-tree failed: ${error.message}`, cause: error });
  }
  let result;
  try {
    result = await runOwnerGit(["commit", "-F", arquivoDaMensagem], { cwd: raizDoRepo, log, prazoEmMs, sinal });
  } catch (error) {
    throw await failWithUndo({ git, raizDoRepo, headConferido, execucao, motivo: `the git commit could not run: ${error.message}`, cause: error });
  }
  const interrompida = result.abortado === true;
  if (result.mortoConfirmado === false) {
    throw new PromotionFailure(
      `${interrompida ? "interrupted" : "the git commit went past the deadline"}, and the death of git and the hooks was not confirmed: a live hook may be changing the tree. `
      + `Nothing was undone: the promotion state stayed in the tree of ${raizDoRepo}, and .git/index.lock may be left over. `
      + `Check the processes, then look at \`git status\` (${LOCK_HINT}); log at ${log}`,
      { arvoreSuja: true, interrompida },
    );
  }
  if (result.codigo !== 0) {
    const why = interrompida ? "was interrupted" : result.prazoEsgotado ? "went past the deadline and was stopped" : `finished with code ${result.codigo} (hook refused or the commit failed)`;
    throw await failWithUndo({ git, raizDoRepo, headConferido, execucao, motivo: `the git commit ${why}; log at ${log}`, interrompida });
  }

  const sha = (await git(["rev-parse", "--verify", "HEAD^{commit}"], { cwd: raizDoRepo })).trim();
  const parent = (await git(["rev-parse", "--verify", `${sha}^`], { cwd: raizDoRepo })).trim();
  if (parent !== headConferido) {
    throw new PromotionFailure(`commit ${sha} does not come from ${headConferido} (did a hook change the history?); nothing was undone, check the tree by hand`, { arvoreSuja: true });
  }
  return { sha, arvore: (await git(["rev-parse", "--verify", `${sha}^{tree}`], { cwd: raizDoRepo })).trim() };
}
