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
 * @param {{ folder: string, record: import("./executionRecord.mjs").ExecutionRecord, now: () => Date,
 *           write?: typeof writeRecord, attempts?: number, wait?: (ms: number) => Promise<void> }} data
 */
export function createRecordWriter({
  folder, record, now, write = writeRecord, attempts = WRITE_ATTEMPTS, wait = waitDefault,
}) {
  let current = record;
  const queue = createSerialQueue();
  async function writeWithRetries(next) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await write(folder, next);
      } catch (error) {
        if (attempt >= attempts) throw error;
        await wait(WAIT_BETWEEN_ATTEMPTS_MS * attempt);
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
    record: () => current,
    writeNow: () => persist((r) => r),
    /** @param {string} part  @param {import("./partState.mjs").PartState} state  @param {{ summary?: string | null, log?: string | null, worktree?: object | null, sha?: string | null, executor?: string | null, switchReason?: string | null }} [details] */
    changePart: (part, state, { summary, log, worktree, sha, executor, switchReason } = {}) =>
      persist((r) => updatePartState(r, { part, state, instant: now(), summary, log, worktree, sha, executor, switchReason })),
    /** Writes why the part stays pending (quota, postponed dependency), without a state transition. */
    noteWait: (part, reason) => persist((r) => noteWaitingPart(r, { part, reason, instant: now() })),
    /** Fields of the record outside the parts (integration, situation, final check). */
    append: (fields) => persist((r) => ({ ...r, ...fields })),
  };
}
