// A revisão automática de uma parte com `revisar: true`, depois de o check passar: reviewer → (PASSOU junta) ou
// (FALHOU: uma única correção pelo mesmo adaptador, check de novo, re-revisão só do diff da correção).
// Nunca junta sem PASSOU, e junta o commit que foi revisado, não a branch pelo nome.
// NAO_PROVADO, erro do reviewer ou parte sem mudança ficam aguardando-revisao com a razão no resumo.
import { ROLES } from "../plan/roles.mjs";
import { verifyCheck, recordWork } from "./checkPart.mjs";
import { awaitingReview, withPending, interrompida, mergeAndComplete, mantida } from "./partOutcomes.mjs";
import { describeReview } from "./describeReview.mjs";
import { readPartDiff } from "./readPartDiff.mjs";
import { validateReviewerResponse } from "./validateReviewerResponse.mjs";
import { revertToRecorded } from "./revertToRecorded.mjs";

/**
 * @param {object} dados os mesmos de runOnePart, mais `reviewer` e `prazoDoRevisorEmMs`
 * @param {{ resumo: string, registrado: { commitou: boolean, jaRegistrado?: boolean, sha: string } }} etapa
 * @returns {Promise<import("./partOutcomes.mjs").DesfechoDaParte>}
 */
export async function reviewPart(dados, { resumo, registrado }) {
  const passo = { log: dados.logs.check };
  try {
    return await revisar(dados, { resumo, registrado }, passo);
  } catch (erro) {
    // O log é o do passo em que o erro aconteceu, não o da primeira rodada.
    if (dados.sinal?.aborted) return interrompida(dados, passo.log, erro);
    return { ...mantida(dados, `${erro.name}: ${erro.message}`, "falhou"), log: passo.log };
  }
}

async function revisar(dados, { resumo, registrado }, passo) {
  const { parte, worktree, logs } = dados;
  // "Já estava registrado" (a revisão roda) é diferente de "nada mudou desde a base" (não há o que revisar).
  if (!registrado.commitou && !registrado.jaRegistrado) {
    return awaitingReview(dados, `${resumo}\nrevisão não rodou: a parte não mudou nada`, logs.check, registrado.sha);
  }
  passo.log = logs.diff;
  const diff = await readPartDiff({ pasta: worktree.pasta, de: worktree.base, ate: registrado.sha, arquivo: logs.diff });
  const modo = ROLES[parte.papel].revisaoObrigatoria ? "adversarial" : "normal";
  passo.log = logs.revisao;
  const primeira = await consultarRevisor(dados, { parte, diff, modo, achadosAnteriores: [] }, logs.revisao, registrado.sha);
  if (primeira.desfecho) return primeira.desfecho;

  const resumoDaRevisao = `${resumo}\n${describeReview("revisão", primeira.revisao)}`;
  if (primeira.revisao.veredito === "PASSOU") return mergeAndComplete(dados, resumoDaRevisao, logs.revisao, registrado.sha);
  if (primeira.revisao.veredito !== "FALHOU") return awaitingReview(dados, resumoDaRevisao, logs.revisao, registrado.sha);
  return corrigirEReverRevisar(dados, { resumo: resumoDaRevisao, shaAnterior: registrado.sha, achados: bloqueantes(primeira.revisao) }, passo);
}

const bloqueantes = ({ achados }) => achados.filter((achado) => achado.bloqueia);

async function corrigirEReverRevisar(dados, { resumo, shaAnterior, achados }, passo) {
  const { parte, worktree, logs } = dados;
  passo.log = logs.correcao;
  await revertToRecorded({ pasta: worktree.pasta, sha: shaAnterior });
  const resposta = await dados.adaptador({ ...parte, correcao: achados }, {
    pasta: worktree.pasta, registro: logs.correcao, prazoEmMs: dados.prazoDoAdaptadorEmMs, sinal: dados.sinal,
  });
  if (dados.sinal?.aborted) return interrompida(dados, logs.correcao);
  if (resposta.status !== "PRONTO") {
    return { ...mantida(dados, `${resumo}\ncorreção ${resposta.status}: ${withPending(resposta)}`, "bloqueada"), log: logs.correcao };
  }
  if (resposta.unrequestedFiles.length > 0) {
    return { ...mantida(dados, `${resumo}\na correção mexeu fora do pedido: ${resposta.unrequestedFiles.join(", ")}`, "falhou"), log: logs.correcao };
  }
  const registrado = await recordWork(dados);
  if (!registrado.commitou) return awaitingReview(dados, `${resumo}\ncorreção: não mudou nada`, logs.correcao, shaAnterior);
  passo.log = logs.checkDaCorrecao;
  const falhaDoCheck = await verifyCheck(dados, logs.checkDaCorrecao, registrado.sha);
  if (falhaDoCheck) return { ...falhaDoCheck, resumo: `${resumo}\ncorreção: ${falhaDoCheck.resumo}` };

  passo.log = logs.diffDaCorrecao;
  const diff = await readPartDiff({ pasta: worktree.pasta, de: shaAnterior, ate: registrado.sha, arquivo: logs.diffDaCorrecao });
  passo.log = logs.reRevisao;
  const segunda = await consultarRevisor(dados, { parte, diff, modo: "re-revisao", achadosAnteriores: achados }, logs.reRevisao, registrado.sha);
  if (segunda.desfecho) return { ...segunda.desfecho, resumo: `${resumo}\n${segunda.desfecho.resumo}` };
  const resumoFinal = `${resumo}\n${describeReview("re-revisão", segunda.revisao)}`;
  if (segunda.revisao.veredito === "PASSOU") return mergeAndComplete(dados, resumoFinal, logs.reRevisao, registrado.sha);
  return awaitingReview(dados, resumoFinal, logs.reRevisao, registrado.sha);
}

/** @returns {Promise<{ revisao: object } | { desfecho: import("./partOutcomes.mjs").DesfechoDaParte }>} */
async function consultarRevisor(dados, pedido, log, sha) {
  let revisao;
  try {
    revisao = await dados.reviewer(pedido, { pasta: dados.worktree.pasta, registro: log, prazoEmMs: dados.prazoDoRevisorEmMs, sinal: dados.sinal });
  } catch (erro) {
    if (dados.sinal?.aborted) return { desfecho: interrompida(dados, log, erro) };
    return { desfecho: awaitingReview(dados, `erro do reviewer (${pedido.modo}): ${erro.name}: ${erro.message}`, log, sha) };
  }
  if (dados.sinal?.aborted) return { desfecho: interrompida(dados, log) };
  const problema = validateReviewerResponse(revisao);
  if (problema) {
    return { desfecho: awaitingReview(dados, `resposta inválida do reviewer (${pedido.modo}): ${problema}`, log, sha) };
  }
  return { revisao };
}
