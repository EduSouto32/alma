// The outcomes a part can have, and the end-of-path steps that runOnePart and reviewPart share.
import { BranchOutsideRecordError } from "../worktrees/branchOutsideRecordError.mjs";
import { mergePartIntoIntegration } from "../worktrees/mergePartIntoIntegration.mjs";
import { partMergeMessage } from "./mergeMessage.mjs";
import { removeWithoutLoss } from "./removeWithoutLoss.mjs";

/**
 * note: what the owner needs to know about the worktree that was left behind (the list of what remained), for the final output.
 * sha: the part's recorded commit, when it exists; the record keeps it for the resume.
 * motivo: only in the "not merged" outcome (branch outside the recorded sha), for whoever decides the message; it never goes into the record.
 * @typedef {{ estado: "pronta" | "falhou" | "bloqueada" | "aguardando-revisao", resumo: string, log?: string, nota?: string, sha?: string, motivo?: string }} DesfechoDaParte
 */

export const INTERRUPTION_SUMMARY = "interrupted";

export const withPending = (response) => (response.pendente.trim() === "" ? response.resumo : `${response.resumo}\nPending: ${response.pendente}`);

/** The subject is short and fixed; the task goes in the body. */
export const partCommitMessage = (parte) => `parte ${parte.id}\n\n${parte.tarefa.trim()}`;

/** Outcome in which the worktree is kept for inspection. */
export function mantida(dados, resumo, estado) {
  return { estado, resumo, nota: `worktree kept at ${dados.worktree.pasta} (part ${dados.parte.id}: ${estado})` };
}

/** The error travels along: almost always it is just the effect of the abort, but it can be a real failure that coincided with it. */
export function interrompida(dados, log, error) {
  const resumo = error ? `${INTERRUPTION_SUMMARY} (${error.name}: ${error.message})` : INTERRUPTION_SUMMARY;
  return { ...mantida(dados, resumo, "falhou"), log };
}

/** The worktree and branch stay for review (or for the owner); the reason goes in the summary. */
export function awaitingReview(dados, summary, log, sha) {
  const { parte, worktree } = dados;
  return {
    estado: "aguardando-revisao",
    resumo: `${summary}\nbranch ${worktree.branch} kept for review`,
    log,
    ...(sha && { sha }),
    nota: `worktree kept at ${worktree.pasta} (part ${parte.id}: awaiting review, branch ${worktree.branch})`,
  };
}

/**
 * Merges the recorded commit (not the branch by name) and removes the worktree. If the branch moved after the record, nothing is
 * merged: a part with review stays in aguardando-revisao, a part without review fails, and the worktree stays in both cases.
 * A merge that was done never becomes a failure: if cleaning the worktree throws after it, the part is ready with a note.
 */
export async function mergeAndComplete(dados, summary, log, recordedSha) {
  try {
    await dados.filaDoGit(() =>
      mergePartIntoIntegration({
        raizDoRepo: dados.raizDoRepo, branchDaIntegracao: dados.branchDaIntegracao, branchDaParte: dados.worktree.branch,
        shaDaParte: recordedSha, mensagem: partMergeMessage(dados.parte.id),
      }),
    );
  } catch (error) {
    if (!(error instanceof BranchOutsideRecordError)) throw error;
    const withReason = `${summary}\nnot merged: ${error.message}`;
    const notMerged = dados.parte.revisar === true ? awaitingReview(dados, withReason, log, recordedSha) : { ...mantida(dados, withReason, "falhou"), log, sha: recordedSha };
    return { ...notMerged, motivo: error.message };
  }
  let nota;
  try {
    nota = await removePartWorktree(dados);
  } catch (error) {
    nota = `the part is already in the integration, but the worktree was not removed: ${error.name}: ${error.message} (${dados.worktree.pasta})`;
  }
  return { estado: "pronta", resumo: [summary, nota].filter(Boolean).join("\n"), log, sha: recordedSha, ...(nota && { nota }) };
}

export function removePartWorktree(dados) {
  return dados.filaDoGit(() =>
    removeWithoutLoss({
      raizDoRepo: dados.raizDoRepo,
      execucao: dados.execucao,
      parte: dados.parte.id,
      pastaTemporaria: dados.pastaTemporaria,
      tentativa: dados.worktree.tentativa,
      base: dados.branchDaIntegracao,
    }),
  );
}
