import assert from "node:assert/strict";
import { test } from "node:test";
import { ROLES } from "../plan/roles.mjs";
import { chooseExecutor } from "./chooseExecutor.mjs";

const ALL = ["gemini", "opencode", "implementer", "tester"];
const without = (...excluded) => ALL.filter((executor) => !excluded.includes(executor));

/** Alone in the plan, unless the test passes the parts. */
function choose({ role = "mechanical", review, part = { id: "a", role, review }, parts = [part], decision = "normal", available = ALL, stored = null } = {}) {
  return chooseExecutor({ part, parts, decision, available, stored });
}

const explorations = [
  { id: "a", role: "explore" },
  { id: "x", role: "front" },
  { id: "b", role: "explore" },
  { id: "c", role: "explore" },
  { id: "d", role: "explore" },
];
const explore = (id, input = {}) => choose({ part: explorations.find((p) => p.id === id), parts: explorations, ...input });

// By decision and role: who runs without review and with review. null = waits.
const TABLE = {
  normal: {
    explore: ["gemini", "gemini"],
    front: ["gemini", "gemini"],
    mechanical: ["gemini", "gemini"],
    rule: ["implementer", "implementer"],
    "data-tests": ["tester", "tester"],
  },
  "gemini-at-limit": {
    explore: ["opencode", "opencode"],
    front: ["implementer", "implementer"],
    mechanical: ["implementer", "implementer"],
    rule: ["implementer", "implementer"],
    "data-tests": ["tester", "tester"],
  },
  "claude-at-limit": {
    explore: ["gemini", null],
    front: ["gemini", null],
    mechanical: ["gemini", null],
    rule: [null, null],
    "data-tests": [null, null],
  },
  "both-at-limit": {
    explore: [null, null],
    front: [null, null],
    mechanical: [null, null],
    rule: [null, null],
    "data-tests": [null, null],
  },
};

for (const [decision, roles] of Object.entries(TABLE)) {
  test(`${decision}: each role, with and without review, runs on whoever the rule says or waits`, () => {
    assert.deepEqual(Object.keys(roles), Object.keys(ROLES));
    for (const [role, expected] of Object.entries(roles)) {
      for (const [index, review] of [false, true].entries()) {
        const choice = choose({ role, review, decision });
        assert.equal(choice.executor ?? null, expected[index], `${role}, review: ${review}`);
        if (expected[index] === null) assert.match(choice.wait, /at the quota limit/);
      }
    }
  });
}

test("only explore splits the parts with the reserve, which is opencode", () => {
  assert.equal(ROLES.explore.backup, "opencode");
  assert.deepEqual(Object.keys(ROLES).filter((role) => ROLES[role].splitWithBackup), ["explore"]);
});

test("explore alternates by position among the explore parts, and that is not a switch", () => {
  assert.deepEqual(
    ["a", "b", "c", "d"].map((id) => explore(id)),
    ["gemini", "opencode", "gemini", "opencode"].map((executor) => ({ executor, switchReason: null })),
  );
});

test("exploring a part that is not in the plan is an error", () => {
  assert.throws(() => choose({ role: "explore", parts: [] }), /is not in the plan/);
});

test("gemini at the limit: the switch carries the reason, and whoever was already with opencode did not switch", () => {
  const switched = { executor: "opencode", switchReason: "Gemini at the quota limit" };
  assert.deepEqual(explore("a", { decision: "gemini-at-limit" }), switched);
  assert.deepEqual(explore("b", { decision: "gemini-at-limit" }), { executor: "opencode", switchReason: null });
  assert.deepEqual(choose({ role: "front", decision: "gemini-at-limit" }), {
    executor: "implementer",
    switchReason: "Gemini at the quota limit",
  });
});

test("claude at the limit: the division with opencode continues", () => {
  assert.equal(explore("b", { decision: "claude-at-limit" }).executor, "opencode");
});

test("both at the limit: even the part that would be opencode's waits", () => {
  assert.match(explore("b", { decision: "both-at-limit" }).wait, /Claude and Gemini/);
});

test("null decision neither switches nor waits for quota", () => {
  for (const role of Object.keys(ROLES)) {
    assert.deepEqual(choose({ role, review: true, decision: null }), {
      executor: ROLES[role].executor,
      switchReason: null,
    });
  }
});

test("reserve unavailable: the part waits and the reason says so", () => {
  const decision = "gemini-at-limit";
  assert.match(choose({ decision, available: without("implementer") }).wait, /reserve implementer is unavailable/);
  assert.match(explore("a", { decision, available: without("opencode") }).wait, /reserve opencode is unavailable/);
  assert.match(explore("b", { decision, available: without("opencode") }).wait, /reserve opencode is unavailable/);
});

test("opencode unavailable in the division: stays with gemini, and the reason says so", () => {
  assert.deepEqual(explore("b", { available: without("opencode") }), {
    executor: "gemini",
    switchReason: "opencode unavailable: the part stays with gemini",
  });
});

test("role's executor unavailable, without quota limit: waits instead of switching", () => {
  assert.deepEqual(choose({ available: without("gemini") }), { wait: "gemini unavailable" });
  assert.deepEqual(choose({ role: "rule", available: [] }), { wait: "implementer unavailable" });
  assert.deepEqual(explore("b", { available: without("gemini", "opencode") }), { wait: "gemini unavailable" });
});

const onReserve = { executor: "implementer", switchReason: "Gemini at the quota limit" };

test("recorded executor with room is kept, with its switch reason", () => {
  for (const decision of ["normal", "gemini-at-limit", null]) {
    assert.deepEqual(choose({ decision, stored: onReserve }), onReserve);
  }
  const onOpencode = { executor: "opencode", switchReason: "Gemini at the quota limit" };
  assert.deepEqual(explore("a", { decision: "claude-at-limit", stored: onOpencode }), onOpencode);
});

test("recorded executor without room: the normal choice applies", () => {
  assert.deepEqual(choose({ decision: "claude-at-limit", stored: onReserve }), { executor: "gemini", switchReason: null });
  const onGemini = { executor: "gemini", switchReason: null };
  assert.deepEqual(choose({ decision: "gemini-at-limit", stored: onGemini }), onReserve);
});

test("recorded executor unavailable: the normal choice applies", () => {
  assert.deepEqual(choose({ available: without("implementer"), stored: onReserve }), {
    executor: "gemini",
    switchReason: null,
  });
});

test("recorded executor does not override the quota wait", () => {
  const stored = { executor: "gemini", switchReason: null };
  assert.ok(choose({ review: true, decision: "claude-at-limit", stored }).wait);
  assert.ok(explore("b", { decision: "both-at-limit", stored: { executor: "opencode", switchReason: null } }).wait);
});

test("recorded executor the role does not admit is ignored: rule never switches", () => {
  const stored = { executor: "gemini", switchReason: null };
  assert.deepEqual(choose({ role: "rule", stored }), { executor: "implementer", switchReason: null });
  assert.ok(choose({ role: "rule", decision: "claude-at-limit", stored }).wait);
});
