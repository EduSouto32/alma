// Takes the integration of a finished execution to the owner's branch, in a single commit, with their hooks and the check.
// Everything runs under the execution's lock, which is taken before the record is read.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { withLockedExecution } from "../execution/withLockedExecution.mjs";
import { executionLocation } from "../execution/executionLocation.mjs";
import { readRecord } from "../execution/readRecord.mjs";
import { GitError } from "../worktrees/gitError.mjs";
import { runGit } from "../worktrees/runGit.mjs";
import { appendToRecord } from "./appendToRecord.mjs";
import { filesChangedByHook } from "./filesChangedByHook.mjs";
import { promotionPaths } from "./promotionPaths.mjs";
import { commitInOwnerTree } from "./commitInOwnerTree.mjs";
import { checkOwnerTree, readTreeChanges } from "./checkOwnerTree.mjs";
import { PromotionFailure } from "./promotionFailure.mjs";
import { buildCandidate } from "./buildCandidate.mjs";
import { buildPromotionMessage } from "./buildPromotionMessage.mjs";
import { recordRejectionReason } from "./recordRejectionReason.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";
import { verifyCandidate } from "./verifyCandidate.mjs";

async function branchTip(git, raizDoRepo, branch, role) {
  try {
    return (await git(["rev-parse", "--verify", "--end-of-options", `refs/heads/${branch}^{commit}`], { cwd: raizDoRepo })).trim();
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    throw new PromotionRejection(`the ${role} branch ${branch} does not exist`);
  }
}

async function writeMessage(file, text) {
  if (typeof text !== "string" || text.trim() === "") throw new PromotionRejection("the commit message is empty");
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, text.endsWith("\n") ? text : `${text}\n`);
}

/**
 * @param {{ raizDoRepo: string, pastaTemporaria: string, executionsFolder: string, execucao: string, branch: string,
 *           mensagem?: string, agora?: () => Date, avisar?: (linha: string) => void, prazoDoCheckEmMs?: number,
 *           prazoDoCommitEmMs?: number, sinal?: AbortSignal, runCheck?: Function, git?: typeof runGit }} dados
 * @returns {Promise<{ resultado: "promovida", sha: string, de: string, nota: string | null } | { resultado: "nada-a-promover" }>}
 * @throws {PromotionRejection} nothing was touched (exit code 2)
 * @throws {import("../execution/executionError.mjs").ExecutionError} nonexistent execution, invalid record or another process's lock (exit code 2)
 * @throws {PromotionFailure} check, hook or infrastructure (exit code 1)
 */
export async function promoteExecution({
  raizDoRepo, pastaTemporaria, executionsFolder, execucao, branch, mensagem, agora = () => new Date(), avisar = () => {},
  prazoDoCheckEmMs, prazoDoCommitEmMs, sinal, runCheck, runOwnerGit, git = runGit,
}) {
  const pastaDaExecucao = executionLocation(executionsFolder, execucao);
  return withLockedExecution(pastaDaExecucao, () => promoteUnderLock({
    raizDoRepo, pastaTemporaria, pastaDaExecucao, execucao, branch, mensagem, agora, avisar, prazoDoCheckEmMs, prazoDoCommitEmMs, sinal, runCheck, runOwnerGit, git,
  }), avisar);
}

async function promoteUnderLock({
  raizDoRepo, pastaTemporaria, pastaDaExecucao, execucao, branch, mensagem, agora, avisar, prazoDoCheckEmMs, prazoDoCommitEmMs, sinal, runCheck, runOwnerGit, git,
}) {
  const record = await readRecord(pastaDaExecucao);
  const tip = record.integracao?.branch ? await branchTip(git, raizDoRepo, record.integracao.branch, "integration") : null;
  const refusal = recordRejectionReason(record, tip);
  if (refusal) throw new PromotionRejection(refusal);
  await branchTip(git, raizDoRepo, branch, "destination");

  const head = await checkOwnerTree({ raizDoRepo, branch, git }).catch((error) => {
    if (error.porMudancasNaArvore && record.promocaoEmAndamento) throw new PromotionRejection(`${error.message}\n${interruptedPromotionWarning(record.promocaoEmAndamento)}`, { cause: error });
    throw error;
  });
  const { branch: branchDaIntegracao, sha: shaDaIntegracao } = record.integracao;
  const { arvore, arvoreDoHead, arvoreDaIntegracao } = await buildCandidate({ raizDoRepo, branch, head, branchDaIntegracao, shaDaIntegracao, git });
  if (arvore === arvoreDoHead) {
    // It may be a promotion commit that the record did not manage to write: the record now says the branch has the content.
    await appendToRecord(pastaDaExecucao, { promocao: { branch, de: head, sha: head, instante: agora().toISOString(), nota: "the branch already had this content" }, promocaoEmAndamento: null });
    return { resultado: "nada-a-promover" };
  }

  const paths = promotionPaths(pastaDaExecucao);
  await writeMessage(paths.mensagem, mensagem ?? buildPromotionMessage(record));
  const notes = [];
  let commit;
  let marked = false;
  try {
    if (arvore === arvoreDaIntegracao && record.checkFinal?.verde === true) {
      avisar("the candidate is the integration tree, which the final check already proved");
    } else {
      avisar(`running the check on the candidate (the tree of ${branch} differs from the integration)`);
      const { nota: note } = await verifyCandidate({
        raizDoRepo, execucao, head, arvore, check: record.check, pastaTemporaria, log: paths.check,
        idsDasPartes: record.partes.map((part) => part.id), prazoEmMs: prazoDoCheckEmMs, sinal, runCheck, git,
      });
      if (note) notes.push(note);
    }
    commit = await commitInOwnerTree({
      raizDoRepo, branch, headConferido: head, arvore, arquivoDaMensagem: paths.mensagem, log: paths.commit,
      execucao, prazoEmMs: prazoDoCommitEmMs, sinal, git, runOwnerGit,
      aoComecar: async () => {
        await appendToRecord(pastaDaExecucao, { promocaoEmAndamento: { branch, de: head, instante: agora().toISOString() } });
        marked = true;
      },
    });
  } catch (error) {
    const cleanTree = error instanceof PromotionRejection || (error instanceof PromotionFailure && !error.arvoreSuja);
    if (error instanceof PromotionFailure) await recordFailure(pastaDaExecucao, { branch, erro: error, agora, soltarMarca: marked && cleanTree });
    else if (marked && cleanTree) await appendToRecord(pastaDaExecucao, { promocaoEmAndamento: null });
    throw error;
  }

  const { sha, arvore: arvoreCommitada } = commit;
  const changed = await filesChangedByHook({ raizDoRepo, arvoreDoCandidato: arvore, arvoreCommitada, git });
  if (changed.length > 0) notes.push(`a hook changed the commit's tree; the check did not cover it: ${changed.join(", ")}`);
  const loose = await readTreeChanges(git, raizDoRepo);
  if (loose.length > 0) notes.push(`the hook left changes outside the commit:\n${loose.join("\n")}`);
  const nota = notes.length > 0 ? notes.join("; ") : null;
  try {
    await appendToRecord(pastaDaExecucao, { promocao: { branch, de: head, sha, instante: agora().toISOString(), nota }, promocaoEmAndamento: null });
  } catch (error) {
    throw new PromotionFailure(`the commit ${sha} was made in ${branch}, but the record could not be updated: ${error.message}`, { cause: error });
  }
  return { resultado: "promovida", sha, de: head, nota };
}

/** The reason for an interruption is always "interrompida"; the whole message goes in `detalhe`. If even that cannot be written, the original message stays. */
async function recordFailure(pastaDaExecucao, { branch, erro, agora, soltarMarca }) {
  const fields = {
    ultimaFalhaDePromocao: {
      branch, instante: agora().toISOString(), motivo: erro.interrompida ? "interrompida" : erro.message, detalhe: erro.message, stash: erro.stash,
    },
  };
  if (soltarMarca) fields.promocaoEmAndamento = null;
  try {
    await appendToRecord(pastaDaExecucao, fields);
  } catch (errorWhenWriting) {
    erro.message += ` (and the record could not be updated: ${errorWhenWriting.message})`;
  }
}

function interruptedPromotionWarning({ de, instante }) {
  return `These changes may be from an interrupted promotion (started at ${instante} on ${de}). Nothing was undone. `
    + `Check with git status and git diff HEAD; if they are its, keep them with git stash push -u or go back with git reset --hard ${de}; `
    + "if git complains about .git/index.lock and no git is running, delete that file.";
}
