// Runs the task for each item with at most `limit` at the same time, and returns the results in the order of the items.
// If a task fails, no new one starts, it waits for those already running, and then rethrows the first error.

/**
 * @template T, R
 * @param {T[]} items
 * @param {number} limit
 * @param {(item: T, index: number) => Promise<R>} task
 * @returns {Promise<R[]>}
 */
export async function runWithLimit(items, limit, task) {
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError(`invalid limit: ${limit}`);
  const results = new Array(items.length);
  let next = 0;
  let failed = false;
  let firstError;
  async function work() {
    while (!failed && next < items.length) {
      const index = next++;
      try {
        results[index] = await task(items[index], index);
      } catch (error) {
        if (!failed) firstError = error;
        failed = true;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, work));
  if (failed) throw firstError;
  return results;
}
