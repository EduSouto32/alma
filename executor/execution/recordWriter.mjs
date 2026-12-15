// The only writer of the execution record: keeps the record in memory and writes each change through a queue,
// so two parts finishing together never trample each other. A write that fails is tried again; only after
// all the attempts does the error propagate, and the memory stays at the last record written.
import { setTimeout as waitDefault } from "node:timers/promises";
import { createSerialQueue } from "./serialQueue.mjs";
import { writeRecord } from "./writeRecord.mjs";
import { noteWaitingPart, updatePartState } from "./executionRecord.mjs";

export const WRITE_ATTEMPTS = 3;
const WAIT_BETWEEN_ATTEMPTS_MS = 50;

/**
 * @param {{ pasta: string, registro: import("./executionRecord.mjs").RegistroDaExecucao, agora: () => Date,
 *           gravar?: typeof writeRecord, tentativas?: number, esperar?: (ms: number) => Promise<void> }} dados
 */
export function createRecordWriter({
  pasta, registro, agora, gravar = writeRecord, tentativas = WRITE_ATTEMPTS, esperar = waitDefault,
}) {
  let current = registro;
  const queue = createSerialQueue();
  async function writeWithRetries(next) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await gravar(pasta, next);
      } catch (error) {
        if (attempt >= tentativas) throw error;
        await esperar(WAIT_BETWEEN_ATTEMPTS_MS * attempt);
      }
    }
  }
  const persist = (change) =>
    queue(async () => {
      const next = change(current);
      await writeWithRetries(next);
      current = next; // only counts after it is written
      return current;
    });
  return {
    registro: () => current,
    gravarAgora: () => persist((r) => r),
    /** @param {string} parte  @param {import("./partState.mjs").EstadoDaParte} estado  @param {{ resumo?: string | null, log?: string | null, worktree?: object | null, sha?: string | null, executor?: string | null, motivoDaTroca?: string | null }} [detalhes] */
    mudarParte: (parte, estado, { resumo, log, worktree, sha, executor, motivoDaTroca } = {}) =>
      persist((r) => updatePartState(r, { parte, estado, instante: agora(), resumo, log, worktree, sha, executor, motivoDaTroca })),
    /** Writes why the part stays pending (quota, postponed dependency), without a state transition. */
    anotarEspera: (parte, motivo) => persist((r) => noteWaitingPart(r, { parte, motivo, instante: agora() })),
    /** Fields of the record outside the parts (integration, situation, final check). */
    acrescentar: (campos) => persist((r) => ({ ...r, ...campos })),
  };
}
