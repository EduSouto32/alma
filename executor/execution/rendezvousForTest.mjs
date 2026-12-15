// A meeting point to test concurrency without depending on the machine's speed: holds whoever arrives until there are
// `howMany` together. Once open, holds one more moment, so an extra part (a leaked limit) shows up in the count.
import { setTimeout as wait } from "node:timers/promises";

const MAX_WAIT_MS = 30_000;
const SLACK_MS = 60;

/**
 * @param {number} howMany
 * @returns {() => Promise<void>} each participant calls once; if the others do not come, it opens by itself at the deadline and the test count flags it
 */
export function rendezvousOf(howMany) {
  let arrived = 0;
  let open;
  const opened = new Promise((resolve) => { open = resolve; });
  return async () => {
    arrived += 1;
    if (arrived >= howMany) open();
    const deadline = new AbortController();
    await Promise.race([opened, wait(MAX_WAIT_MS, undefined, { signal: deadline.signal }).catch(() => undefined)]);
    deadline.abort();
    await wait(SLACK_MS);
  };
}
