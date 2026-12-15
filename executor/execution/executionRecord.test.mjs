import assert from "node:assert/strict";
import { test } from "node:test";
import { partForTest, planForTest } from "../plan/planForTest.mjs";
import { ExecutionError } from "./executionError.mjs";
import { noteWaitingPart, updatePartState, createExecutionRecord } from "./executionRecord.mjs";

const plan = planForTest([
  partForTest("part-a", { role: "explore", files: undefined, review: undefined }),
  partForTest("part-b", { role: "rule" }),
]);

const initialInput = {
  id: "20260105-030409-a1b2",
  plan,
  base: "main",
  start: new Date(Date.UTC(2026, 0, 5, 3, 4, 9)),
};

test("creates the initial record from the plan with all parts pending", () => {
  const record = createExecutionRecord(initialInput);
  assert.deepEqual(record, {
    id: "20260105-030409-a1b2",
    objective: plan.objective,
    check: plan.check,
    base: "main",
    ignoreLimit: false,
    start: "2026-01-05T03:04:09.000Z",
    parts: [
      { id: "part-a", role: "explore", state: "pending", attempts: 0, start: null, end: null, updatedAt: null, summary: null, log: null, worktree: null, sha: null, executor: null, switchReason: null, history: [] },
      { id: "part-b", role: "rule", state: "pending", attempts: 0, start: null, end: null, updatedAt: null, summary: null, log: null, worktree: null, sha: null, executor: null, switchReason: null, history: [] },
    ],
  });
});

test("accepts ignoreLimit true and normalizes instants with toISOString", () => {
  const record = createExecutionRecord({
    ...initialInput,
    ignoreLimit: true,
    start: "2026-01-05T00:04:09-03:00",
  });
  assert.equal(record.ignoreLimit, true);
  assert.equal(record.start, "2026-01-05T03:04:09.000Z");

  const running = updatePartState(record, {
    part: "part-a",
    state: "running",
    instant: "2026-01-05T00:05:00-03:00",
  });
  assert.equal(running.parts[0].start, "2026-01-05T03:05:00.000Z");
  assert.equal(running.parts[0].updatedAt, "2026-01-05T03:05:00.000Z");
});

test("applies state transitions returning a new record without altering the previous one", () => {
  const initial = createExecutionRecord(initialInput);
  const copyOfInitial = structuredClone(initial);

  const running = updatePartState(initial, {
    part: "part-a",
    state: "running",
    instant: "2026-01-05T03:05:00Z",
    log: "logs/part-a.log",
  });

  assert.deepEqual(initial, copyOfInitial);
  assert.notEqual(running, initial);
  assert.notEqual(running.parts, initial.parts);
  assert.deepEqual(running.parts[0], {
    id: "part-a",
    role: "explore",
    state: "running",
    attempts: 1,
    start: "2026-01-05T03:05:00.000Z",
    end: null,
    updatedAt: "2026-01-05T03:05:00.000Z",
    summary: null,
    log: "logs/part-a.log",
    worktree: null,
    sha: null,
    executor: null,
    switchReason: null,
    history: [],
  });
  assert.equal(running.parts[1].state, "pending");

  const copyOfRunning = structuredClone(running);
  const ready = updatePartState(running, {
    part: "part-a",
    state: "done",
    instant: new Date(Date.UTC(2026, 0, 5, 3, 6, 30)),
    summary: "File list returned.",
  });

  assert.deepEqual(running, copyOfRunning);
  assert.deepEqual(ready.parts[0], {
    id: "part-a",
    role: "explore",
    state: "done",
    attempts: 1,
    start: "2026-01-05T03:05:00.000Z",
    end: "2026-01-05T03:06:30.000Z",
    updatedAt: "2026-01-05T03:06:30.000Z",
    summary: "File list returned.",
    log: "logs/part-a.log",
    worktree: null,
    sha: null,
    executor: null,
    switchReason: null,
    history: [],
  });
});

test("a new attempt after failure or review raises the attempts and keeps the previous attempts in the history", () => {
  const initial = createExecutionRecord(initialInput);
  const running1 = updatePartState(initial, {
    part: "part-b",
    state: "running",
    instant: "2026-01-05T03:05:00Z",
    log: "logs/part-b-1.log",
  });
  const failed1 = updatePartState(running1, {
    part: "part-b",
    state: "failed",
    instant: "2026-01-05T03:06:00Z",
    summary: "Validation test broke.",
  });
  const copyOfFailed1 = structuredClone(failed1);

  const running2 = updatePartState(failed1, {
    part: "part-b",
    state: "running",
    instant: "2026-01-05T03:07:00Z",
    log: "logs/part-b-2.log",
  });
  assert.deepEqual(failed1, copyOfFailed1);
  assert.deepEqual(running2.parts[1], {
    id: "part-b",
    role: "rule",
    state: "running",
    attempts: 2,
    start: "2026-01-05T03:07:00.000Z",
    end: null,
    updatedAt: "2026-01-05T03:07:00.000Z",
    summary: null,
    log: "logs/part-b-2.log",
    worktree: null,
    sha: null,
    executor: null,
    switchReason: null,
    history: [
      {
        state: "failed",
        start: "2026-01-05T03:05:00.000Z",
        end: "2026-01-05T03:06:00.000Z",
        summary: "Validation test broke.",
        log: "logs/part-b-1.log",
        worktree: null,
        sha: null,
        executor: null,
        switchReason: null,
      },
    ],
  });

  const review = updatePartState(running2, {
    part: "part-b",
    state: "awaiting-review",
    instant: "2026-01-05T03:08:00Z",
    summary: "Implementation ready for review.",
  });
  const running3 = updatePartState(review, {
    part: "part-b",
    state: "running",
    instant: "2026-01-05T03:09:00Z",
    log: "logs/part-b-3.log",
  });
  const review2 = updatePartState(running3, {
    part: "part-b",
    state: "awaiting-review",
    instant: "2026-01-05T03:10:00Z",
    summary: "Review fixes applied.",
  });
  const ready = updatePartState(review2, {
    part: "part-b",
    state: "done",
    instant: "2026-01-05T03:11:00Z",
    summary: "Approved in review.",
  });

  assert.deepEqual(ready.parts[1], {
    id: "part-b",
    role: "rule",
    state: "done",
    attempts: 3,
    start: "2026-01-05T03:09:00.000Z",
    end: "2026-01-05T03:11:00.000Z",
    updatedAt: "2026-01-05T03:11:00.000Z",
    summary: "Approved in review.",
    log: "logs/part-b-3.log",
    worktree: null,
    sha: null,
    executor: null,
    switchReason: null,
    history: [
      {
        state: "failed",
        start: "2026-01-05T03:05:00.000Z",
        end: "2026-01-05T03:06:00.000Z",
        summary: "Validation test broke.",
        log: "logs/part-b-1.log",
        worktree: null,
        sha: null,
        executor: null,
        switchReason: null,
      },
      {
        state: "awaiting-review",
        start: "2026-01-05T03:07:00.000Z",
        end: "2026-01-05T03:08:00.000Z",
        summary: "Implementation ready for review.",
        log: "logs/part-b-2.log",
        worktree: null,
        sha: null,
        executor: null,
        switchReason: null,
      },
    ],
  });
});

test("a block before running creates no attempt or history; a block after running archives the attempt when resumed", () => {
  const initial = createExecutionRecord(initialInput);
  const blockedBefore = updatePartState(initial, {
    part: "part-b",
    state: "blocked",
    instant: "2026-01-05T03:05:00Z",
    summary: "Dependency failed.",
  });
  assert.equal(blockedBefore.parts[1].attempts, 0);
  assert.equal(blockedBefore.parts[1].start, null);
  assert.equal(blockedBefore.parts[1].end, null);
  assert.deepEqual(blockedBefore.parts[1].history, []);

  const returnedToPending = updatePartState(blockedBefore, {
    part: "part-b",
    state: "pending",
    instant: "2026-01-05T03:06:00Z",
  });
  assert.equal(returnedToPending.parts[1].attempts, 0);
  assert.deepEqual(returnedToPending.parts[1].history, []);

  const running1 = updatePartState(returnedToPending, {
    part: "part-b",
    state: "running",
    instant: "2026-01-05T03:07:00Z",
    log: "logs/part-b-1.log",
  });
  const blockedAfter = updatePartState(running1, {
    part: "part-b",
    state: "blocked",
    instant: "2026-01-05T03:08:00Z",
    summary: "Waiting for a decision.",
  });
  const pendingAgain = updatePartState(blockedAfter, {
    part: "part-b",
    state: "pending",
    instant: "2026-01-05T03:09:00Z",
  });
  const running2 = updatePartState(pendingAgain, {
    part: "part-b",
    state: "running",
    instant: "2026-01-05T03:10:00Z",
    log: "logs/part-b-2.log",
  });

  assert.equal(running2.parts[1].attempts, 2);
  assert.deepEqual(running2.parts[1].history, [
    {
      state: "blocked",
      start: "2026-01-05T03:07:00.000Z",
      end: "2026-01-05T03:08:00.000Z",
      summary: "Waiting for a decision.",
      log: "logs/part-b-1.log",
      worktree: null,
      sha: null,
      executor: null,
      switchReason: null,
    },
  ]);
});

test("records the other states after running (failed, awaiting-review, blocked) with summary and log", () => {
  for (const target of ["failed", "awaiting-review", "blocked"]) {
    const initial = createExecutionRecord(initialInput);
    const running = updatePartState(initial, {
      part: "part-b",
      state: "running",
      instant: "2026-01-05T03:05:00Z",
    });
    const final = updatePartState(running, {
      part: "part-b",
      state: target,
      instant: "2026-01-05T03:07:00Z",
      summary: `Finished in ${target}`,
      log: `logs/${target}.log`,
    });
    assert.equal(final.parts[1].state, target);
    assert.equal(final.parts[1].attempts, 1);
    assert.equal(final.parts[1].start, "2026-01-05T03:05:00.000Z");
    assert.equal(final.parts[1].end, "2026-01-05T03:07:00.000Z");
    assert.equal(final.parts[1].summary, `Finished in ${target}`);
    assert.equal(final.parts[1].log, `logs/${target}.log`);
  }
});

test("refuses an invalid transition of a part, citing both states", () => {
  const initial = createExecutionRecord(initialInput);
  assert.throws(
    () => updatePartState(initial, { part: "part-a", state: "done", instant: "2026-01-05T03:05:00Z" }),
    (error) => error instanceof ExecutionError && error.message.includes("pending") && error.message.includes("done"),
  );

  const running = updatePartState(initial, { part: "part-a", state: "running", instant: "2026-01-05T03:05:00Z" });
  const ready = updatePartState(running, { part: "part-a", state: "done", instant: "2026-01-05T03:06:00Z" });
  assert.throws(
    () => updatePartState(ready, { part: "part-a", state: "running", instant: "2026-01-05T03:07:00Z" }),
    (error) => error instanceof ExecutionError && error.message.includes("done") && error.message.includes("running"),
  );
});

test("refuses to update a nonexistent part, citing its id", () => {
  const initial = createExecutionRecord(initialInput);
  assert.throws(
    () => updatePartState(initial, { part: "does-not-exist", state: "running", instant: "2026-01-05T03:05:00Z" }),
    (error) => error instanceof ExecutionError && error.message.includes("does-not-exist"),
  );
});

test("validates the plan with validatePlan and converts the errors into ExecutionError", () => {
  const cases = [
    [planForTest([]), /at least one part/],
    [planForTest([partForTest("a"), partForTest("a")]), /repeated id/],
    [planForTest([partForTest("a", { role: "nonexistent" })]), /role: "nonexistent" does not exist/],
    [
      planForTest([
        partForTest("a", { dependsOn: ["b"] }),
        partForTest("b", { dependsOn: ["a"] }),
      ]),
      /cycle/,
    ],
    [
      planForTest([
        partForTest("a", { files: ["src/x.mjs"] }),
        partForTest("b", { files: ["src/x.mjs"] }),
      ]),
      /can run together/,
    ],
    [planForTest([partForTest("a")], { format: 99 }), /format/],
  ];

  for (const [invalidPlan, pattern] of cases) {
    assert.throws(
      () => createExecutionRecord({ ...initialInput, plan: invalidPlan }),
      (error) => error instanceof ExecutionError && pattern.test(error.message),
    );
  }
});

test("refuses invalid inputs on creation and on update", () => {
  assert.throws(() => createExecutionRecord({ ...initialInput, id: "ID Invalid" }), ExecutionError);
  assert.throws(() => createExecutionRecord({ ...initialInput, base: "  " }), ExecutionError);
  assert.throws(() => createExecutionRecord({ ...initialInput, ignoreLimit: "sim" }), ExecutionError);
  assert.throws(() => createExecutionRecord({ ...initialInput, start: "not-a-date" }), ExecutionError);

  const initial = createExecutionRecord(initialInput);
  assert.throws(
    () => updatePartState(initial, { part: "part-a", state: "running", instant: new Date("invalid") }),
    ExecutionError,
  );
  assert.throws(
    () => updatePartState(initial, { part: "part-a", state: "running", instant: "2026-01-05T03:05:00Z", log: "   " }),
    ExecutionError,
  );
});

test("noteWaitingPart records the reason on the pending part without changing the state or counting an attempt, and running clears the summary", () => {
  const record = createExecutionRecord(initialInput);
  const instant = new Date(Date.UTC(2026, 0, 5, 3, 5, 0));
  const waiting = noteWaitingPart(record, { part: "part-b", reason: "Claude at the quota limit", instant });
  const part = waiting.parts[1];
  assert.deepEqual([part.state, part.attempts, part.summary, part.history], ["pending", 0, "Claude at the quota limit", []]);
  assert.equal(record.parts[1].summary, null, "the original record does not change");
  const running = updatePartState(waiting, { part: "part-b", state: "running", instant });
  assert.deepEqual([running.parts[1].summary, running.parts[1].attempts], [null, 1]);
});

test("noteWaitingPart refuses a nonexistent part, a part that is not pending, and an empty reason", () => {
  const record = createExecutionRecord(initialInput);
  const instant = new Date(Date.UTC(2026, 0, 5, 3, 5, 0));
  assert.throws(() => noteWaitingPart(record, { part: "x", reason: "m", instant }), /does not exist/);
  assert.throws(() => noteWaitingPart(record, { part: "part-a", reason: " ", instant }), ExecutionError);
  const running = updatePartState(record, { part: "part-a", state: "running", instant });
  assert.throws(() => noteWaitingPart(running, { part: "part-a", reason: "m", instant }), /only a pending part/);
});

const WORKTREE = { folder: "/r.worktrees/e/part-b", branch: "soul-agents/e/part-b", base: "abc", attempt: 1 };
const change = (record, state, extra = {}, minute = 5) =>
  updatePartState(record, { part: "part-b", state, instant: `2026-01-05T03:0${minute}:00Z`, ...extra });

test("the worktree enters with running, the sha enters with the outcome, and both stay when the state changes without informing them", () => {
  const running = change(createExecutionRecord(initialInput), "running", { worktree: WORKTREE });
  assert.deepEqual(running.parts[1].worktree, WORKTREE);
  assert.equal(running.parts[1].sha, null);
  const awaiting = change(running, "awaiting-review", { sha: "def" }, 6);
  assert.deepEqual([awaiting.parts[1].worktree, awaiting.parts[1].sha], [WORKTREE, "def"]);
  const ready = change(awaiting, "done", { summary: "ok" }, 7);
  assert.deepEqual([ready.parts[1].worktree, ready.parts[1].sha], [WORKTREE, "def"]);
});

test("when the attempt restarts (running or pending) worktree and sha go to the history and are zeroed", () => {
  const failed = change(change(createExecutionRecord(initialInput), "running", { worktree: WORKTREE }), "failed", { sha: "def" }, 6);
  const running2 = change(failed, "running", { worktree: { ...WORKTREE, attempt: 2 } }, 7);
  assert.deepEqual([running2.parts[1].history[0].worktree, running2.parts[1].history[0].sha], [WORKTREE, "def"]);
  assert.equal(running2.parts[1].worktree.attempt, 2);
  assert.equal(running2.parts[1].sha, null);

  const pending = change(failed, "pending", {}, 7);
  assert.deepEqual([pending.parts[1].worktree, pending.parts[1].sha], [null, null]);
  assert.deepEqual([pending.parts[1].history[0].worktree, pending.parts[1].history[0].sha], [WORKTREE, "def"]);
  const withoutWorktree = change(pending, "running", {}, 8);
  assert.equal(withoutWorktree.parts[1].worktree, null);
});

test("failed -> ready (merge done and not recorded) keeps worktree and sha; awaiting-review -> pending clears them", () => {
  const failed = change(change(createExecutionRecord(initialInput), "running", { worktree: WORKTREE }), "failed", { sha: "def" }, 6);
  const ready = change(failed, "done", {}, 7);
  assert.deepEqual([ready.parts[1].state, ready.parts[1].sha], ["done", "def"]);
  const awaiting = change(change(createExecutionRecord(initialInput), "running", { worktree: WORKTREE }), "awaiting-review", { sha: "def" }, 6);
  const pending = change(awaiting, "pending", {}, 7);
  assert.deepEqual([pending.parts[1].state, pending.parts[1].worktree, pending.parts[1].sha, pending.parts[1].history.length], ["pending", null, null, 1]);
});

const executorOf = (part) => [part.executor, part.switchReason];
const SWITCH = { executor: "implementer", switchReason: "gemini at the quota limit" };

test("running without a switch keeps the executor with a null reason, and both stay after the outcome", () => {
  const running = change(createExecutionRecord(initialInput), "running", { executor: "gemini" });
  assert.deepEqual(executorOf(running.parts[1]), ["gemini", null]);
  const ready = change(running, "done", {}, 6);
  assert.deepEqual(executorOf(ready.parts[1]), ["gemini", null]);
  assert.deepEqual(executorOf(ready.parts[0]), [null, null], "the part that never ran has no executor");
});

test("running with a switch keeps the executor and the reason, and both stay after the outcome", () => {
  const running = change(createExecutionRecord(initialInput), "running", SWITCH);
  assert.deepEqual(executorOf(running.parts[1]), [SWITCH.executor, SWITCH.switchReason]);
  const failed = change(running, "failed", { executor: null, switchReason: null }, 6);
  assert.deepEqual(executorOf(failed.parts[1]), [SWITCH.executor, SWITCH.switchReason]);
});

test("a new attempt archives the previous executor and reason in the history", () => {
  const failed = change(change(createExecutionRecord(initialInput), "running", SWITCH), "failed", {}, 6);
  const running2 = change(failed, "running", { executor: "gemini" }, 7);
  assert.deepEqual(executorOf(running2.parts[1].history[0]), [SWITCH.executor, SWITCH.switchReason]);
  assert.deepEqual(executorOf(running2.parts[1]), ["gemini", null]);

  const pending = change(failed, "pending", {}, 7);
  assert.deepEqual(executorOf(pending.parts[1]), [null, null]);
  assert.deepEqual(executorOf(pending.parts[1].history[0]), [SWITCH.executor, SWITCH.switchReason]);
});

test("refuses an empty executor or switch reason, a non-text one, or one outside the move to running", () => {
  const initial = createExecutionRecord(initialInput);
  for (const field of ["executor", "switchReason"]) {
    for (const value of ["  ", 7]) {
      assert.throws(() => change(initial, "running", { [field]: value }), (error) => error instanceof ExecutionError && error.message.includes(field));
    }
    const running = change(initial, "running");
    assert.throws(() => change(running, "done", { [field]: "gemini" }, 6), /only applies when the part goes to "running"/);
  }
});

test("an old record, without executor or switchReason, stays readable and becomes null", () => {
  const old = createExecutionRecord(initialInput);
  for (const part of old.parts) { delete part.executor; delete part.switchReason; }
  const blocked = change(old, "blocked");
  assert.deepEqual(executorOf(blocked.parts[1]), [null, null]);

  const running = change(old, "running");
  delete running.parts[1].executor;
  delete running.parts[1].switchReason;
  const failed = change(running, "failed", {}, 6);
  assert.deepEqual(executorOf(failed.parts[1]), [null, null]);
  delete failed.parts[1].executor;
  delete failed.parts[1].switchReason;
  const running2 = change(failed, "running", {}, 7);
  assert.deepEqual(executorOf(running2.parts[1].history[0]), [null, null]);
});

test("an old record, without worktree or sha, stays readable and enters the history as null", () => {
  const old = createExecutionRecord(initialInput);
  for (const part of old.parts) { delete part.worktree; delete part.sha; }
  const running = change(old, "running");
  assert.deepEqual([running.parts[1].worktree, running.parts[1].sha], [null, null]);
  const failed = change(running, "failed", {}, 6);
  assert.deepEqual([failed.parts[1].worktree, failed.parts[1].sha], [null, null]);
  const running2 = change(failed, "running", {}, 7);
  assert.deepEqual([running2.parts[1].history[0].worktree, running2.parts[1].history[0].sha], [null, null]);
});
