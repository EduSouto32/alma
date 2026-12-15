import assert from "node:assert/strict";
import { test } from "node:test";
import { readOrcaQuota } from "./orcaQuota.mjs";

const NOW = 1_700_000_000;

function orcaJson(series) {
  return JSON.stringify({ version: 1, series });
}

test("reads the last point of the requested account and of Gemini, and lists the Claude accounts ignoring default", () => {
  const content = orcaJson({
    "local|claude|default|session": { windowMinutes: 300, points: [[NOW - 60, 99, NOW + 600]] },
    "local|claude|default|weekly": { windowMinutes: 10080, points: [[NOW - 60, 88, NOW + 600]] },
    "local|claude|personal|session": {
      windowMinutes: 300,
      points: [
        [NOW - 600, 10, NOW + 3600],
        [NOW - 60, 42, NOW + 3600],
      ],
    },
    "local|claude|personal|weekly": {
      windowMinutes: 10080,
      points: [[NOW - 60, 65, null]],
    },
    "local|claude|work|session": {
      windowMinutes: 300,
      points: [[NOW - 60, 25, NOW + 3600]],
    },
    "local|claude|work|weekly": {
      windowMinutes: 10080,
      points: [[NOW - 60, 12, NOW + 3600]],
    },
    "local|antigravity|default|gemini-5h": {
      windowMinutes: 300,
      points: [
        [NOW - 300, 50, NOW + 1000],
        [NOW - 30, 15, NOW + 1000],
      ],
    },
    "local|antigravity|default|gemini-weekly": {
      windowMinutes: 10080,
      points: [[NOW - 30, 30, NOW + 5000]],
    },
  });

  const result = readOrcaQuota({ content, account: "personal", now: NOW });
  assert.deepEqual(result, {
    claude: { session: 42, week: 65 },
    gemini: { session: 15, week: 30 },
    claudeAccounts: [
      { account: "work", worst: 25 },
      { account: "personal", worst: 65 },
    ],
  });
});

test("an expired reading (reset moment in the past or equal to now) becomes 0", () => {
  const content = orcaJson({
    "local|claude|personal|session": {
      windowMinutes: 300,
      points: [[NOW - 600, 95, NOW - 1]],
    },
    "local|claude|personal|weekly": {
      windowMinutes: 10080,
      points: [[NOW - 600, 82, NOW]],
    },
    "local|antigravity|default|gemini-5h": {
      windowMinutes: 300,
      points: [[NOW - 600, 77, NOW + 1]],
    },
    "local|antigravity|default|gemini-weekly": {
      windowMinutes: 10080,
      points: [[NOW - 600, 54, null]],
    },
  });

  const result = readOrcaQuota({ content, account: "personal", now: NOW });
  assert.deepEqual(result.claude, { session: 0, week: 0 });
  assert.deepEqual(result.gemini, { session: 77, week: 54 });
  assert.deepEqual(result.claudeAccounts, [{ account: "personal", worst: 0 }]);
});

test("a nonexistent account returns claude null, but keeps gemini and claudeAccounts", () => {
  const content = orcaJson({
    "local|claude|personal|session": { windowMinutes: 300, points: [[NOW - 60, 30, NOW + 600]] },
    "local|antigravity|default|gemini-5h": { windowMinutes: 300, points: [[NOW - 60, 20, NOW + 600]] },
  });

  const result = readOrcaQuota({ content, account: "does-not-exist", now: NOW });
  assert.equal(result.claude, null);
  assert.deepEqual(result.gemini, { session: 20, week: null });
  assert.deepEqual(result.claudeAccounts, [{ account: "personal", worst: 30 }]);
});

test("the default account requested explicitly is read into claude, but stays out of claudeAccounts", () => {
  const content = orcaJson({
    "local|claude|default|session": { windowMinutes: 300, points: [[NOW - 60, 55, NOW + 600]] },
    "local|claude|default|weekly": { windowMinutes: 10080, points: [[NOW - 60, 40, NOW + 600]] },
  });

  const result = readOrcaQuota({ content, account: "default", now: NOW });
  assert.deepEqual(result.claude, { session: 55, week: 40 });
  assert.deepEqual(result.claudeAccounts, []);
});

test("missing series or series without points become null without throwing an exception", () => {
  const content = orcaJson({
    "local|claude|personal|session": { windowMinutes: 300, points: [] },
    "local|claude|personal|weekly": { windowMinutes: 10080, points: [] },
  });

  const result = readOrcaQuota({ content, account: "personal", now: NOW });
  assert.deepEqual(result, { claude: null, gemini: null, claudeAccounts: [] });
});

test("invalid, empty or series-less JSON returns everything null/empty without throwing an exception", () => {
  const empty = { claude: null, gemini: null, claudeAccounts: [] };

  for (const content of ["{broken", "", "   ", null, undefined, "null", "[]", '{"version":1}']) {
    assert.deepEqual(readOrcaQuota({ content, account: "personal", now: NOW }), empty);
  }
});
