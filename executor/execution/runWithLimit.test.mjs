import assert from "node:assert/strict";
import { test } from "node:test";
import { runWithLimit } from "./runWithLimit.mjs";

test("never goes past the limit at the same time, and returns the results in the order of the items", async () => {
  let running = 0;
  let max = 0;
  const results = await runWithLimit([1, 2, 3, 4, 5], 2, async (item) => {
    max = Math.max(max, ++running);
    await new Promise((resolve) => setTimeout(resolve, 10));
    running--;
    return item * 10;
  });
  assert.deepEqual(results, [10, 20, 30, 40, 50]);
  assert.equal(max, 2);
});

test("an empty list returns an empty list", async () => {
  assert.deepEqual(await runWithLimit([], 3, async () => 1), []);
});

test("on failure, no new item starts and the first error is rethrown", async () => {
  const started = [];
  await assert.rejects(
    runWithLimit([1, 2, 3, 4], 1, async (item) => {
      started.push(item);
      if (item === 2) throw new Error("falhou 2");
    }),
    /falhou 2/,
  );
  assert.deepEqual(started, [1, 2]);
});

test("refuses a limit that is not a positive integer", async () => {
  for (const limit of [0, -1, 1.5, Number.NaN]) await assert.rejects(runWithLimit([1], limit, async () => 1), RangeError);
});
