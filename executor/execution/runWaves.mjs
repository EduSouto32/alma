// Goes through the waves in order. Only pending parts run: in a new execution they are all; in a resume, the ones still missing.
import { chooseExecutor } from "./chooseExecutor.mjs";
import { partsDeferredByDependency } from "./partsDeferredByDependency.mjs";
import { partsBlockedByDependency } from "./partsBlockedByDependency.mjs";
import { runWave } from "./runWave.mjs";

/**
 * Before each wave, each part gets an executor from the quota (see chooseExecutor). Those that wait (and those that depend on a
 * pending part) do not run and stay pending; the others go on. A failure or block in a dependency beats the wait: the part becomes blocked.
 * @returns {Promise<boolean>} true if any part stayed pending because of the quota
 */
export async function runWaves({ plano, ondas, contexto, escritor, seguirNoLimite, lerCota, avisar }) {
  const partsById = new Map(plano.partes.map((parte) => [parte.id, parte]));
  const disponiveis = Object.keys(contexto.adaptadores);
  let stoppedByQuota = false;
  for (const [index, planWave] of ondas.entries()) {
    if (contexto.sinal?.aborted) return stoppedByQuota;
    const recorded = new Map(escritor.registro().partes.map((parte) => [parte.id, parte]));
    const states = new Map([...recorded].map(([id, parte]) => [id, parte.estado]));
    const wave = planWave.filter((parte) => states.get(parte) === "pendente");
    const blocked = partsBlockedByDependency(wave, plano.partes, states);
    for (const { id, motivo } of blocked) {
      await escritor.mudarParte(id, "bloqueada", { resumo: motivo });
      avisar(`${id}: bloqueada (${motivo})`);
    }
    const blockedIds = new Set(blocked.map((item) => item.id));
    const candidates = wave.filter((parte) => !blockedIds.has(parte));
    const deferred = partsDeferredByDependency(candidates, plano.partes, states);
    const deferredIds = new Set(deferred.map((item) => item.id));
    const toRun = candidates.filter((parte) => !deferredIds.has(parte)).map((parte) => partsById.get(parte));
    const runnable = [];
    const holding = [];
    const waits = deferred.map(({ id, motivo }) => ({ id, motivo }));
    if (toRun.length > 0) {
      // Whoever goes on at the limit does not read the quota: without a decision, nobody switches or waits for it.
      const decisao = seguirNoLimite ? null : await lerCota();
      for (const parte of toRun) {
        const choice = chooseExecutor({ parte, partes: plano.partes, decisao, disponiveis, gravado: executorGravado(recorded.get(parte.id)) });
        if (choice.espera) {
          holding.push(`${parte.id} (${choice.espera})`);
          waits.push({ id: parte.id, motivo: choice.espera });
        } else runnable.push({ parte, ...choice });
      }
    }
    if (holding.length > 0) {
      avisar(`wave ${index + 1}: stay pending because of the quota: ${holding.join(", ")} (use --seguir-no-limite to run them anyway)`);
    }
    if (deferred.length > 0) avisar(`wave ${index + 1}: wait for a part pending because of the quota: ${deferred.map(({ id, motivo }) => `${id} (${motivo})`).join(", ")}`);
    for (const { id, motivo } of waits) await escritor.anotarEspera(id, motivo);
    stoppedByQuota ||= waits.length > 0;
    if (runnable.length > 0) await runWave({ escolhidas: runnable, contexto });
  }
  return stoppedByQuota;
}

/**
 * The choice of the last attempt that had an executor. The part that went back to pending carries it in the history; one that never ran
 * (or only has attempts from an old record, without an executor) is chosen from scratch.
 */
function executorGravado(recorded) {
  const attempt = [...(recorded.historico ?? []), recorded].findLast((item) => item.executor);
  return attempt ? { executor: attempt.executor, motivoDaTroca: attempt.motivoDaTroca ?? null } : null;
}
