// Runs the parts of a wave: one worktree per part, all created from the integration at the start of the wave, and up to
// `maximoSimultaneo` parts at the same time. Each outcome goes to the record.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { createWorktree } from "../worktrees/createWorktree.mjs";
import { firstFreeAttempt } from "../worktrees/firstFreeAttempt.mjs";
import { resolveBase } from "../worktrees/resolveBase.mjs";
import { LOGS_FOLDER, logPaths } from "./logPaths.mjs";
import { removeWithoutLoss } from "./removeWithoutLoss.mjs";
import { runWithLimit } from "./runWithLimit.mjs";
import { runOnePart } from "./runOnePart.mjs";

export const MAX_CONCURRENT_PARTS = 8;

/**
 * @param {{
 *   escolhidas: ({ parte: import("../plan/validatePlan.mjs").Parte } & import("./chooseExecutor.mjs").Escolha)[], contexto: object
 * }} dados each part comes with the executor chosen for it. contexto: execucao, check, raizDoRepo, branchDaIntegracao, pastaTemporaria, pastaDaExecucao, escritor, filaDoGit,
 *   adaptadores, avisar, notas (list that receives what the owner needs to see), and optionally sinal, maximoSimultaneo,
 *   prazoDoAdaptadorEmMs, prazoDoCheckEmMs, runCheck, reviewer, prazoDoRevisorEmMs
 * An infrastructure error (record, worktree, git) propagates after the parts already in progress finish; no new one starts.
 */
export async function runWave({ escolhidas, contexto }) {
  await mkdir(path.join(contexto.pastaDaExecucao, LOGS_FOLDER), { recursive: true });
  const base = await resolveBase({ raizDoRepo: contexto.raizDoRepo, base: contexto.branchDaIntegracao });
  const jobs = [];
  for (const chosen of escolhidas) {
    const { parte } = chosen;
    if (contexto.sinal?.aborted) break;
    try {
      const worktreeData = { raizDoRepo: contexto.raizDoRepo, execucao: contexto.execucao, parte: parte.id, pastaTemporaria: contexto.pastaTemporaria };
      const recorded = contexto.escritor.registro().partes.find((item) => item.id === parte.id).tentativas;
      const tentativa = await firstFreeAttempt({ ...worktreeData, aPartirDe: recorded + 1 });
      const { pasta, branch } = await createWorktree({ ...worktreeData, tentativa, base });
      jobs.push({ ...chosen, worktree: { pasta, branch, base, tentativa } });
    } catch (error) {
      jobs.push({ ...chosen, falhaNaCriacao: `${error.name}: ${error.message}` });
    }
  }
  const started = new Set();
  try {
    await runWithLimit(jobs, contexto.maximoSimultaneo ?? MAX_CONCURRENT_PARTS, (job) => {
      if (contexto.sinal?.aborted) return undefined; // interrupted before starting: stays pending
      started.add(job);
      return runJob(job, contexto);
    });
  } finally {
    await removeUnusedWorktrees(jobs.filter((job) => job.worktree && !started.has(job)), contexto);
  }
}

/** Interruption or infrastructure error: the worktree of whoever did not even start has no work and leaves. */
async function removeUnusedWorktrees(jobs, contexto) {
  for (const { parte, worktree } of jobs) {
    const nota = await contexto.filaDoGit(() =>
      removeWithoutLoss({
        raizDoRepo: contexto.raizDoRepo,
        execucao: contexto.execucao,
        parte: parte.id,
        pastaTemporaria: contexto.pastaTemporaria,
        tentativa: worktree.tentativa,
        base: contexto.branchDaIntegracao,
      }),
    );
    if (nota) contexto.notas.push(`${parte.id}: ${nota}`);
  }
}

async function runJob({ parte, executor, motivoDaTroca, worktree, falhaNaCriacao }, contexto) {
  const { escritor } = contexto;
  const tentativa = escritor.registro().partes.find((item) => item.id === parte.id).tentativas + 1;
  const logs = logPaths(contexto.pastaDaExecucao, parte.id, tentativa);
  await escritor.mudarParte(parte.id, "rodando", { log: logs.agy, worktree: worktree ?? null, executor, motivoDaTroca });
  contexto.avisar(motivoDaTroca ? `${parte.id}: rodando with ${executor} (${motivoDaTroca})` : `${parte.id}: rodando`);
  const outcome = falhaNaCriacao
    ? { estado: "falhou", resumo: `could not create the worktree: ${falhaNaCriacao}` }
    : await runOnePart({
        parte,
        worktree,
        logs,
        execucao: contexto.execucao,
        check: contexto.check,
        branchDaIntegracao: contexto.branchDaIntegracao,
        raizDoRepo: contexto.raizDoRepo,
        pastaTemporaria: contexto.pastaTemporaria,
        adaptador: contexto.adaptadores[executor],
        filaDoGit: contexto.filaDoGit,
        sinal: contexto.sinal,
        prazoDoAdaptadorEmMs: contexto.prazoDoAdaptadorEmMs,
        prazoDoCheckEmMs: contexto.prazoDoCheckEmMs,
        runCheck: contexto.runCheck,
        reviewer: contexto.reviewer,
        prazoDoRevisorEmMs: contexto.prazoDoRevisorEmMs,
      });
  if (outcome.nota) contexto.notas.push(`${parte.id}: ${outcome.nota}`);
  await escritor.mudarParte(parte.id, outcome.estado, { resumo: outcome.resumo, log: outcome.log, sha: outcome.sha });
  contexto.avisar(`${parte.id}: ${outcome.estado}`);
}
