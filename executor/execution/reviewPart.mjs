// The automatic review of a part with `revisar: true`, after the check passes: reviewer → (PASSOU merges) or
// (FALHOU: a single fix by the same adapter, check again, re-review of the fix's diff only).
// Never merges without PASSOU, and merges the commit that was reviewed, not the branch by name.
// NAO_PROVADO, a reviewer error or a part with no change stay in aguardando-revisao with the reason in the summary.
import { ROLES } from "../plan/roles.mjs";
import { verifyCheck, recordWork } from "./checkPart.mjs";
import { awaitingReview, withPending, interrompida, mergeAndComplete, mantida } from "./partOutcomes.mjs";
import { describeReview } from "./describeReview.mjs";
import { readPartDiff } from "./readPartDiff.mjs";
import { validateReviewerResponse } from "./validateReviewerResponse.mjs";
import { revertToRecorded } from "./revertToRecorded.mjs";

/**
 * @param {object} dados the same as runOnePart, plus `reviewer` and `prazoDoRevisorEmMs`
 * @param {{ resumo: string, registrado: { commitou: boolean, jaRegistrado?: boolean, sha: string } }} etapa
 * @returns {Promise<import("./partOutcomes.mjs").DesfechoDaParte>}
 */
export async function reviewPart(dados, { resumo, registrado }) {
  const step = { log: dados.logs.check };
  try {
    return await review(dados, { resumo, registrado }, step);
  } catch (error) {
    // The log is the one of the step where the error happened, not the first round's.
    if (dados.sinal?.aborted) return interrompida(dados, step.log, error);
    return { ...mantida(dados, `${error.name}: ${error.message}`, "falhou"), log: step.log };
  }
}

async function review(dados, { resumo, registrado }, step) {
  const { parte, worktree, logs } = dados;
  // "Already recorded" (the review runs) is different from "nothing changed since the base" (there is nothing to review).
  if (!registrado.commitou && !registrado.jaRegistrado) {
    return awaitingReview(dados, `${resumo}\nreview did not run: the part changed nothing`, logs.check, registrado.sha);
  }
  step.log = logs.diff;
  const diff = await readPartDiff({ pasta: worktree.pasta, de: worktree.base, ate: registrado.sha, arquivo: logs.diff });
  const mode = ROLES[parte.papel].revisaoObrigatoria ? "adversarial" : "normal";
  step.log = logs.revisao;
  const first = await askReviewer(dados, { parte, diff, modo: mode, achadosAnteriores: [] }, logs.revisao, registrado.sha);
  if (first.desfecho) return first.desfecho;

  const reviewSummary = `${resumo}\n${describeReview("review", first.revisao)}`;
  if (first.revisao.veredito === "PASSOU") return mergeAndComplete(dados, reviewSummary, logs.revisao, registrado.sha);
  if (first.revisao.veredito !== "FALHOU") return awaitingReview(dados, reviewSummary, logs.revisao, registrado.sha);
  return fixAndReReview(dados, { resumo: reviewSummary, shaAnterior: registrado.sha, achados: blockingFindings(first.revisao) }, step);
}

const blockingFindings = ({ achados }) => achados.filter((finding) => finding.bloqueia);

async function fixAndReReview(dados, { resumo, shaAnterior, achados }, step) {
  const { parte, worktree, logs } = dados;
  step.log = logs.correcao;
  await revertToRecorded({ pasta: worktree.pasta, sha: shaAnterior });
  const response = await dados.adaptador({ ...parte, correcao: achados }, {
    pasta: worktree.pasta, registro: logs.correcao, prazoEmMs: dados.prazoDoAdaptadorEmMs, sinal: dados.sinal,
  });
  if (dados.sinal?.aborted) return interrompida(dados, logs.correcao);
  if (response.status !== "PRONTO") {
    return { ...mantida(dados, `${resumo}\nfix ${response.status}: ${withPending(response)}`, "bloqueada"), log: logs.correcao };
  }
  if (response.unrequestedFiles.length > 0) {
    return { ...mantida(dados, `${resumo}\nthe fix changed outside the request: ${response.unrequestedFiles.join(", ")}`, "falhou"), log: logs.correcao };
  }
  const registrado = await recordWork(dados);
  if (!registrado.commitou) return awaitingReview(dados, `${resumo}\nfix: changed nothing`, logs.correcao, shaAnterior);
  step.log = logs.checkDaCorrecao;
  const checkFailure = await verifyCheck(dados, logs.checkDaCorrecao, registrado.sha);
  if (checkFailure) return { ...checkFailure, resumo: `${resumo}\nfix: ${checkFailure.resumo}` };

  step.log = logs.diffDaCorrecao;
  const diff = await readPartDiff({ pasta: worktree.pasta, de: shaAnterior, ate: registrado.sha, arquivo: logs.diffDaCorrecao });
  step.log = logs.reRevisao;
  const second = await askReviewer(dados, { parte, diff, modo: "re-revisao", achadosAnteriores: achados }, logs.reRevisao, registrado.sha);
  if (second.desfecho) return { ...second.desfecho, resumo: `${resumo}\n${second.desfecho.resumo}` };
  const finalSummary = `${resumo}\n${describeReview("re-review", second.revisao)}`;
  if (second.revisao.veredito === "PASSOU") return mergeAndComplete(dados, finalSummary, logs.reRevisao, registrado.sha);
  return awaitingReview(dados, finalSummary, logs.reRevisao, registrado.sha);
}

/** @returns {Promise<{ revisao: object } | { desfecho: import("./partOutcomes.mjs").DesfechoDaParte }>} */
async function askReviewer(dados, request, log, sha) {
  let revisao;
  try {
    revisao = await dados.reviewer(request, { pasta: dados.worktree.pasta, registro: log, prazoEmMs: dados.prazoDoRevisorEmMs, sinal: dados.sinal });
  } catch (error) {
    if (dados.sinal?.aborted) return { desfecho: interrompida(dados, log, error) };
    return { desfecho: awaitingReview(dados, `reviewer error (${request.modo}): ${error.name}: ${error.message}`, log, sha) };
  }
  if (dados.sinal?.aborted) return { desfecho: interrompida(dados, log) };
  const problem = validateReviewerResponse(revisao);
  if (problem) {
    return { desfecho: awaitingReview(dados, `invalid reviewer response (${request.modo}): ${problem}`, log, sha) };
  }
  return { revisao };
}
