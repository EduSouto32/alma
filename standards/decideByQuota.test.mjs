import assert from "node:assert/strict";
import { test } from "node:test";
import { decideByQuota } from "./decideByQuota.mjs";

test("exact limit: 79 stays normal and 80 hits the limit on any window", () => {
  assert.equal(
    decideByQuota({ claude: { session: 79, week: 79 }, gemini: { session: 79, week: 79 } }),
    "normal",
  );
  assert.equal(
    decideByQuota({ claude: { session: 80, week: 10 }, gemini: { session: 79, week: 79 } }),
    "claude-at-limit",
  );
  assert.equal(
    decideByQuota({ claude: { session: 10, week: 80 }, gemini: { session: 79, week: 79 } }),
    "claude-at-limit",
  );
  assert.equal(
    decideByQuota({ claude: { session: 79, week: 79 }, gemini: { session: 80, week: 10 } }),
    "gemini-at-limit",
  );
  assert.equal(
    decideByQuota({ claude: { session: 79, week: 79 }, gemini: { session: 10, week: 80 } }),
    "gemini-at-limit",
  );
  assert.equal(
    decideByQuota({ claude: { session: 80, week: 10 }, gemini: { session: 10, week: 80 } }),
    "both-at-limit",
  );
});

test("unknown quota (null) does not count as at the limit", () => {
  assert.equal(decideByQuota({ claude: null, gemini: null }), "normal");
  assert.equal(decideByQuota({ claude: null, gemini: { session: 80, week: 0 } }), "gemini-at-limit");
  assert.equal(decideByQuota({ claude: { session: 0, week: 80 }, gemini: null }), "claude-at-limit");
  assert.equal(
    decideByQuota({ claude: { session: null, week: null }, gemini: { session: null, week: 90 } }),
    "gemini-at-limit",
  );
});

test("respects a custom limit", () => {
  assert.equal(
    decideByQuota({ claude: { session: 69, week: 50 }, gemini: { session: 70, week: 20 }, limit: 70 }),
    "gemini-at-limit",
  );
  assert.equal(
    decideByQuota({ claude: { session: 85, week: 85 }, gemini: { session: 85, week: 85 }, limit: 90 }),
    "normal",
  );
});
