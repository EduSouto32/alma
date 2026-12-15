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
export async function runWaves({ plan, waves, context, writer, ignoreLimit, readQuota, warn }) {
  const partsById = new Map(plan.parts.map((part) => [part.id, part]));
  const available = Object.keys(context.adapters);
  let stoppedByQuota = false;
  for (const [index, planWave] of waves.entries()) {
    if (context.signal?.aborted) return stoppedByQuota;
    const recorded = new Map(writer.record().parts.map((part) => [part.id, part]));
    const states = new Map([...recorded].map(([id, part]) => [id, part.state]));
    const wave = planWave.filter((part) => states.get(part) === "pending");
    const blocked = partsBlockedByDependency(wave, plan.parts, states);
    for (const { id, reason } of blocked) {
      await writer.changePart(id, "blocked", { summary: reason });
      warn(`${id}: blocked (${reason})`);
    }
    const blockedIds = new Set(blocked.map((item) => item.id));
    const candidates = wave.filter((part) => !blockedIds.has(part));
    const deferred = partsDeferredByDependency(candidates, plan.parts, states);
    const deferredIds = new Set(deferred.map((item) => item.id));
    const toRun = candidates.filter((part) => !deferredIds.has(part)).map((part) => partsById.get(part));
    const runnable = [];
    const holding = [];
    const waits = deferred.map(({ id, reason }) => ({ id, reason }));
    if (toRun.length > 0) {
      // Whoever goes on at the limit does not read the quota: without a decision, nobody switches or waits for it.
      const decision = ignoreLimit ? null : await readQuota();
      for (const part of toRun) {
        const choice = chooseExecutor({ part, parts: plan.parts, decision, available, stored: storedExecutor(recorded.get(part.id)) });
        if (choice.wait) {
          holding.push(`${part.id} (${choice.wait})`);
          waits.push({ id: part.id, reason: choice.wait });
        } else runnable.push({ part, ...choice });
      }
    }
    if (holding.length > 0) {
      warn(`wave ${index + 1}: stay pending because of the quota: ${holding.join(", ")} (use --ignore-limit to run them anyway)`);
    }
    if (deferred.length > 0) warn(`wave ${index + 1}: wait for a part pending because of the quota: ${deferred.map(({ id, reason }) => `${id} (${reason})`).join(", ")}`);
    for (const { id, reason } of waits) await writer.noteWait(id, reason);
    stoppedByQuota ||= waits.length > 0;
    if (runnable.length > 0) await runWave({ choices: runnable, context });
  }
  return stoppedByQuota;
}

/**
 * The choice of the last attempt that had an executor. The part that went back to pending carries it in the history; one that never ran
 * (or only has attempts from an old record, without an executor) is chosen from scratch.
 */
function storedExecutor(recorded) {
  const attempt = [...(recorded.history ?? []), recorded].findLast((item) => item.executor);
  return attempt ? { executor: attempt.executor, switchReason: attempt.switchReason ?? null } : null;
}
