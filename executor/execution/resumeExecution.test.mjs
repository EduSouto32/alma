import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { ExecutionError } from "./executionError.mjs";
import { runPlan } from "./runPlan.mjs";
import { writeRecord } from "./writeRecord.mjs";
import { readRecord } from "./readRecord.mjs";
import { resumeExecution } from "./resumeExecution.mjs";
import { LOCK_FILE } from "./lockExecution.mjs";
import {
  createFakeAdapter, createRepositoryWithCheck, createFakeReviewer, writerPart, readerPart, testPlan, verdict,
} from "./executionForTest.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.clean())));

/** Runs the plan once (the execution that "stopped") and returns the repository and the id to resume. */
async function firstRun(parts, { script, quota = "normal", reviewer = createFakeReviewer().reviewer } = {}) {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  const fake = createFakeAdapter(script);
  const result = await runPlan({
    plan: testPlan(parts), repoRoot: repo.root, tempFolder: repo.tempFolder, executionsFolder: repo.executionsFolder,
    adapters: { gemini: fake.adapter, implementer: fake.adapter }, base: "main", readQuota: async () => quota, reviewer,
  });
  return { repo, id: result.id, result, folder: result.executionFolder };
}

async function resume({ repo, id }, { script, quota = "normal", reviewer = createFakeReviewer().reviewer, ...options } = {}) {
  const fake = createFakeAdapter(script);
  const result = await resumeExecution({
    id, repoRoot: repo.root, tempFolder: repo.tempFolder, executionsFolder: repo.executionsFolder,
    mount: async () => ({ adapters: { gemini: fake.adapter, implementer: fake.adapter }, reviewer }),
    readQuota: async () => quota, ...options,
  });
  const record = await readRecord(result.executionFolder);
  return { result, record, fake, states: Object.fromEntries(record.parts.map((part) => [part.id, part.state])) };
}

/** Simulates the process that died: the record gets parts "running" back and no final situation. */
async function asDeadProcess({ folder }, change) {
  const record = await readRecord(folder);
  for (const part of record.parts) change(part);
  delete record.status; delete record.reason; delete record.end; delete record.finalCheck;
  await writeRecord(folder, record);
}

const refusal = (promise, text) => assert.rejects(promise, (error) => error instanceof ExecutionError && text.test(error.message));

test("a part that failed runs again, the ready ones do not run again, and the resume stays in the record", async () => {
  const parts = [writerPart("a"), writerPart("b")];
  const execution = await firstRun(parts, { script: { a: { files: { "a/x.txt": "1" } }, b: { throws: "fell" } } });
  assert.equal(execution.result.code, 1);
  const { result, record, fake, states } = await resume(execution, { script: { b: { files: { "b/y.txt": "2" } } }, ignoreLimit: true });
  assert.equal(result.code, 0);
  assert.equal(result.status, "completed");
  assert.deepEqual(states, { a: "done", b: "done" });
  assert.deepEqual(fake.state.calls, ["b"]);
  assert.equal(record.finalCheck.green, true);
  assert.equal(record.resumes.length, 1);
  const [resumption] = record.resumes;
  assert.deepEqual({ ...resumption, start: typeof resumption.start }, {
    start: "string", ignoreLimit: true, redo: [], previousStatus: "incomplete", previousReason: null,
  });
  const files = (await runGit(["ls-tree", "-r", "--name-only", result.integrationBranch], { cwd: execution.repo.root })).split("\n");
  assert.ok(files.includes("a/x.txt") && files.includes("b/y.txt"));
});

test("a part blocked by another's failure runs again together with it", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b", { dependsOn: ["a"] })], { script: { a: { throws: "fell" } } });
  const { result, fake, states } = await resume(execution);
  assert.equal(result.code, 0);
  assert.deepEqual(states, { a: "done", b: "done" });
  assert.deepEqual(fake.state.calls, ["a", "b"]);
});

test("awaiting-review stays as it is without --redo: nothing runs and the execution stays incomplete", async () => {
  const execution = await firstRun([writerPart("a", { review: true })], { script: { a: { files: { "a/x.txt": "1" } } } });
  const { result, fake, states } = await resume(execution);
  assert.equal(states.a, "awaiting-review");
  assert.equal(result.code, 1);
  assert.deepEqual(fake.state.calls, []);
});

test("--redo puts the awaiting-review part back to run in a new attempt", async () => {
  const execution = await firstRun([writerPart("a", { review: true })], { script: { a: { files: { "a/x.txt": "1" } } } });
  const { result, record, fake, states } = await resume(execution, {
    redo: ["a", "a"], script: { a: { files: { "a/x.txt": "2" } } }, reviewer: createFakeReviewer([verdict("PASSED")]).reviewer,
  });
  assert.deepEqual(fake.state.calls, ["a"]);
  assert.equal(states.a, "done");
  assert.equal(result.code, 0);
  assert.equal(record.parts[0].attempts, 2);
  assert.deepEqual(record.resumes[0].redo, ["a"]);
});

test("--redo only applies to an awaiting-review part, and the part must be in the plan; the record does not change", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { script: { b: { throws: "fell" } } });
  const before = await readRecord(execution.folder);
  await refusal(resume(execution, { redo: ["b"] }), /--redo only applies to a part in awaiting-review: b \(failed\)/);
  await refusal(resume(execution, { redo: ["a"] }), /a \(done\)/);
  await refusal(resume(execution, { redo: ["z"] }), /not in the plan: z/);
  assert.deepEqual(await readRecord(execution.folder), before);
});

test("a completed execution has nothing to resume", async () => {
  const execution = await firstRun([writerPart("a")]);
  assert.equal(execution.result.status, "completed");
  await refusal(resume(execution), /is already completed/);
});

test("an execution without plan.json is refused with the reason", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { script: { b: { throws: "fell" } } });
  await rm(path.join(execution.folder, "plan.json"));
  await refusal(resume(execution), /has no plan\.json/);
});

test("a stored plan with ids or roles different from the record is refused", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { script: { b: { throws: "fell" } } });
  const originalPlan = testPlan([writerPart("a"), writerPart("b")]);
  await writeFile(path.join(execution.folder, "plan.json"), JSON.stringify(testPlan([writerPart("a"), writerPart("c")])));
  await refusal(resume(execution), /b is only in the record; c is only in the plan|c is only in the plan; b is only in the record/);
  await writeFile(path.join(execution.folder, "plan.json"), JSON.stringify({ ...originalPlan, parts: [writerPart("a"), readerPart("b")] }));
  await refusal(resume(execution), /b has role explore in the plan and mechanical in the record/);
});

test("an execution that does not exist is refused", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  await refusal(resume({ repo, id: "20260105-030409-a1b2" }), /does not exist/);
});

test("dead process after the merge and before saving: the part becomes done and does not run again, with the final check", async () => {
  const execution = await firstRun([writerPart("a", { files: ["a/"] })], { script: { a: { files: { "a/x.txt": "1" } } } });
  await asDeadProcess(execution, (part) => { part.state = "running"; });
  const { result, record, fake, states } = await resume(execution);
  assert.deepEqual(fake.state.calls, []);
  assert.equal(states.a, "done");
  assert.equal(record.parts[0].summary, "merge found in the integration; the record did not manage to save it");
  assert.equal(result.code, 0);
  assert.equal(record.finalCheck.green, true);
  assert.equal(record.resumes[0].previousStatus, null);
});

test("a merge made counts even with the part marked failed and with a check sha that did not pass", async () => {
  const execution = await firstRun([writerPart("a")], { script: { a: { files: { "a/x.txt": "1" } } } });
  await asDeadProcess(execution, (part) => { part.state = "failed"; });
  const { states, fake } = await resume(execution);
  assert.equal(states.a, "done");
  assert.deepEqual(fake.state.calls, []);
});

test("dead process during the part, without merge: it becomes failed, goes back to pending and runs in a new attempt", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { script: { a: { files: { "a/x.txt": "1" } }, b: { throws: "fell" } } });
  await asDeadProcess(execution, (part) => { if (part.id === "b") part.state = "running"; });
  const { result, record, fake, states } = await resume(execution, { script: { b: { files: { "b/y.txt": "2" } } } });
  assert.deepEqual(fake.state.calls, ["b"]);
  assert.deepEqual(states, { a: "done", b: "done" });
  assert.equal(result.code, 0);
  assert.equal(record.parts[1].history.at(-1).summary, "the process died before saving the part's outcome");
});

test("a merge by another author with the same message proves nothing", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { script: { a: { files: { "a/x.txt": "1" } }, b: { throws: "fell" } } });
  const { root } = execution.repo;
  const branch = `soul-agents/${execution.id}/_integration`;
  const git = (...args) => runGit(args, { cwd: root });
  await git("checkout", "-q", "--detach", branch);
  await git("commit", "--allow-empty", "-q", "-m", "joins a part b");
  const sha = (await git("rev-parse", "HEAD")).trim();
  await git("checkout", "-q", "main");
  await git("update-ref", `refs/heads/${branch}`, sha);
  const { fake, states } = await resume(execution, { script: { b: { files: { "b/y.txt": "2" } } } });
  assert.equal(states.b, "done");
  assert.deepEqual(fake.state.calls, ["b"], "b ran: the commit without both parents and from another author does not count as a merge");
});

/** The resume with one fake adapter per executor, to know who ran the part. */
async function resumeByExecutor(execution, { script, ...options } = {}) {
  const fakes = Object.fromEntries(["gemini", "opencode", "implementer"].map((executor) => [executor, createFakeAdapter(script)]));
  const perExecutor = (read) => Object.fromEntries(Object.entries(fakes).map(([executor, fake]) => [executor, read(fake)]));
  const resumption = await resume(execution, {
    mount: async () => ({ adapters: perExecutor((fake) => fake.adapter), reviewer: createFakeReviewer().reviewer }),
    ...options,
  });
  return { ...resumption, calls: perExecutor((fake) => [...fake.state.calls].sort()) };
}

const whoRan = (part) => [part.executor, part.switchReason];
const SWITCH_REASON = "Gemini at the quota limit";

/** The part that went to implementer by the switch and failed. */
const failedOnReserve = () => firstRun([writerPart("a")], { quota: "gemini-at-limit", script: { a: { throws: "fell" } } });

test("the resume keeps the recorded executor, even with gemini back", async () => {
  const execution = await failedOnReserve();
  const { calls, record, states } = await resumeByExecutor(execution, { script: { a: { files: { "a/x.txt": "1" } } } });
  assert.deepEqual(calls, { gemini: [], opencode: [], implementer: ["a"] });
  assert.equal(states.a, "done");
  assert.deepEqual(whoRan(record.parts[0]), ["implementer", SWITCH_REASON]);
  assert.deepEqual(whoRan(record.parts[0].history[0]), ["implementer", SWITCH_REASON]);
});

test("the recorded executor survives a resume in which the part only waited", async () => {
  const execution = await failedOnReserve();
  const waited = await resumeByExecutor(execution, { quota: "both-at-limit" });
  assert.equal(waited.states.a, "pending");
  const { calls, record } = await resumeByExecutor(execution);
  assert.deepEqual(calls, { gemini: [], opencode: [], implementer: ["a"] });
  assert.deepEqual(whoRan(record.parts[0]), ["implementer", SWITCH_REASON]);
});

test("resume in which the recorded executor is at the limit: the part is chosen again", async () => {
  const execution = await failedOnReserve();
  const { calls, record } = await resumeByExecutor(execution, { quota: "claude-at-limit" });
  assert.deepEqual(calls, { gemini: ["a"], opencode: [], implementer: [] });
  assert.deepEqual(whoRan(record.parts[0]), ["gemini", null]);
  assert.deepEqual(whoRan(record.parts[0].history[0]), ["implementer", SWITCH_REASON]);
});

test("explore keeps the recorded opencode, even if the split would give gemini", async () => {
  const execution = await firstRun([readerPart("a"), writerPart("b")], { script: { b: { throws: "fell" } } });
  await asDeadProcess(execution, (part) => {
    if (part.id === "a") Object.assign(part, { state: "running", executor: "opencode", switchReason: SWITCH_REASON });
  });
  const { calls, record } = await resumeByExecutor(execution);
  assert.deepEqual(calls, { gemini: ["b"], opencode: ["a"], implementer: [] });
  assert.deepEqual(whoRan(record.parts[0]), ["opencode", SWITCH_REASON]);
});

test("a part that never ran is chosen from scratch on resume", async () => {
  const execution = await firstRun([writerPart("a")], { quota: "both-at-limit" });
  const { calls, record } = await resumeByExecutor(execution, { script: { a: { files: { "a/x.txt": "1" } } } });
  assert.deepEqual(calls, { gemini: ["a"], opencode: [], implementer: [] });
  assert.deepEqual(whoRan(record.parts[0]), ["gemini", null]);
});

test("old record, without executor nor switchReason in the parts and history: chooses the executor from scratch and finishes", async () => {
  const execution = await failedOnReserve();
  await resume(execution, { script: { a: { throws: "fell again" } } });
  const old = await readRecord(execution.folder);
  assert.equal(old.parts[0].history.length, 1);
  for (const part of old.parts) {
    delete part.executor;
    delete part.switchReason;
    for (const attempt of part.history) {
      delete attempt.executor;
      delete attempt.switchReason;
    }
  }
  await writeRecord(execution.folder, old);
  const { result, calls, record, states } = await resumeByExecutor(execution, {
    script: { a: { files: { "a/x.txt": "1" } } },
  });
  assert.equal(result.code, 0);
  assert.equal(result.status, "completed");
  assert.deepEqual(states, { a: "done" });
  assert.deepEqual(calls, { gemini: ["a"], opencode: [], implementer: [] });
  assert.deepEqual(whoRan(record.parts[0]), ["gemini", null]);
  assert.deepEqual(whoRan(record.parts[0].history[1]), [null, null]);
});

test("resume with Gemini at the limit: explore split and the writing part go to the reserves", async () => {
  const parts = [readerPart("a"), writerPart("b")];
  const execution = await firstRun(parts, { quota: "both-at-limit" });
  const { calls, record } = await resumeByExecutor(execution, { quota: "gemini-at-limit" });
  assert.deepEqual(calls, { gemini: [], opencode: ["a"], implementer: ["b"] });
  assert.deepEqual(record.parts.map(whoRan), [["opencode", SWITCH_REASON], ["implementer", SWITCH_REASON]]);
});

test("resume: the rule part waits with Claude at the limit", async () => {
  const execution = await firstRun([writerPart("a", { role: "rule", review: true })], { quota: "both-at-limit" });
  const { calls, record, result } = await resumeByExecutor(execution, { quota: "claude-at-limit" });
  assert.equal(result.code, 3);
  assert.deepEqual(calls, { gemini: [], opencode: [], implementer: [] });
  assert.equal(record.parts[0].summary, "Claude at the quota limit, and the part requires review");
});

test("resume after quota: the pending part runs when the quota returns, and stays pending again if still at the limit", async () => {
  const execution = await firstRun([writerPart("a")], { quota: "both-at-limit" });
  assert.equal(execution.result.code, 3);
  const stillAtLimit = await resume(execution, { quota: "both-at-limit" });
  assert.equal(stillAtLimit.result.code, 3);
  assert.equal(stillAtLimit.result.status, "stopped-by-quota");
  assert.equal(stillAtLimit.record.resumes.length, 1);
  const { result, record, fake } = await resume(execution, { script: { a: { files: { "a/x.txt": "1" } } } });
  assert.equal(result.code, 0);
  assert.deepEqual(fake.state.calls, ["a"]);
  assert.equal(record.resumes.length, 2);
  assert.equal(record.resumes[1].previousStatus, "stopped-by-quota");
});

test("--ignore-limit on resume runs the part without reading the quota", async () => {
  const execution = await firstRun([readerPart("a")], { quota: "both-at-limit" });
  const { result, record } = await resume(execution, {
    quota: "both-at-limit", ignoreLimit: true, readQuota: async () => { throw new Error("should not read the quota"); },
  });
  assert.equal(result.code, 0);
  assert.equal(record.resumes[0].ignoreLimit, true);
});

test("everything ready and the final check red: only the final check runs again", async () => {
  const execution = await firstRun([writerPart("a", { files: ["a/", "F1.txt"] }), writerPart("b", { files: ["b/", "F2.txt"] })], {
    script: { a: { files: { "a/x.txt": "1", "F1.txt": "1" } }, b: { files: { "b/y.txt": "2", "F2.txt": "1" } } },
  });
  assert.equal(execution.result.code, 1);
  const { result, record, fake } = await resume(execution);
  assert.deepEqual(fake.state.calls, []);
  assert.equal(result.code, 1);
  assert.equal(record.finalCheck.green, false);
  assert.equal(record.resumes.length, 1);
});

test("missing integration branch: recreates it from the record's base if no part is ready", async () => {
  const execution = await firstRun([writerPart("a")], { quota: "both-at-limit" });
  await runGit(["branch", "-D", `soul-agents/${execution.id}/_integration`], { cwd: execution.repo.root });
  const { result, record, states } = await resume(execution, { script: { a: { files: { "a/x.txt": "1" } } } });
  assert.equal(result.code, 0);
  assert.equal(states.a, "done");
  assert.equal(record.integration.base, record.base);
});

test("missing integration branch with a ready part: refuses, without changing the record", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { script: { b: { throws: "fell" } } });
  await runGit(["branch", "-D", `soul-agents/${execution.id}/_integration`], { cwd: execution.repo.root });
  const before = await readRecord(execution.folder);
  await refusal(resume(execution), /no longer exists, but there are ready parts \(a\)/);
  assert.deepEqual(await readRecord(execution.folder), before);
});

test("the execution lock holds from start to end: another live process holds it, and it is released afterwards", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { script: { b: { throws: "fell" } } });
  const lockFile = path.join(execution.folder, LOCK_FILE);
  await writeFile(lockFile, JSON.stringify({ pid: process.pid, instant: new Date().toISOString(), token: "of-other" }));
  const before = await readRecord(execution.folder);
  await refusal(resume(execution), /is already running/);
  assert.deepEqual(await readRecord(execution.folder), before);
  assert.equal(existsSync(lockFile), true, "the other's lock is not touched");
  await rm(lockFile);
  await resume(execution);
  assert.equal(existsSync(lockFile), false);
  await refusal(resume(execution), /is already completed/);
  assert.equal(existsSync(lockFile), false, "the refusal also releases the lock");
});

test("refuses when an adapter or reviewer is missing, before changing the record", async () => {
  const execution = await firstRun([writerPart("a", { review: true })], { script: { a: { files: { "a/x.txt": "1" } } } });
  const before = await readRecord(execution.folder);
  await refusal(
    resumeExecution({
      id: execution.id, repoRoot: execution.repo.root, tempFolder: execution.repo.tempFolder, executionsFolder: execution.repo.executionsFolder,
      mount: async () => ({ adapters: { gemini: async () => {} } }),
    }),
    /no reviewer was configured/,
  );
  assert.deepEqual(await readRecord(execution.folder), before);
});

test("a write that fails in the middle of the resume closes the record as an infrastructure error, and the next resume finishes", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { script: { a: { files: { "a/x.txt": "1" } }, b: { throws: "fell" } } });
  let calls = 0;
  const writeThatFailsThreeTimes = async (...args) => {
    calls++;
    if (calls >= 2 && calls <= 4) throw new Error("disco full");
    return writeRecord(...args);
  };
  const { result, record, fake } = await resume(execution, { write: writeThatFailsThreeTimes });
  assert.equal(result.status, "incomplete");
  assert.equal(result.code, 1);
  assert.match(record.reason, /infrastructure error: disco full/);
  assert.equal(record.resumes.length, 1);
  assert.deepEqual(fake.state.calls, []);
  const next = await resume(execution, { script: { b: { files: { "b/y.txt": "2" } } } });
  assert.equal(next.result.code, 0);
  assert.equal(next.record.resumes.length, 2);
  assert.deepEqual(next.fake.state.calls, ["b"]);
});

test("interruption during the resume closes as interrupted, and the next resume finishes", async () => {
  const execution = await firstRun([writerPart("a"), writerPart("b")], { script: { b: { throws: "fell" } } });
  const controller = new AbortController();
  const interrupted = await resume(execution, { script: { b: { onRun: () => { controller.abort(); throw new Error("aborted"); } } }, signal: controller.signal });
  assert.equal(interrupted.result.status, "interrupted");
  assert.equal(interrupted.result.code, 1);
  assert.equal(interrupted.states.b, "failed");
  const next = await resume(execution, { script: { b: { files: { "b/y.txt": "2" } } } });
  assert.equal(next.result.code, 0);
  assert.equal(next.record.resumes[1].previousStatus, "interrupted");
});

test("dependent on an awaiting-review part, without --redo, stays blocked and nothing runs", async () => {
  const execution = await firstRun([writerPart("a", { review: true }), writerPart("b", { dependsOn: ["a"] })], { script: { a: { files: { "a/x.txt": "1" } } } });
  const { states, fake, result } = await resume(execution);
  assert.deepEqual(states, { a: "awaiting-review", b: "blocked" });
  assert.deepEqual(fake.state.calls, []);
  assert.equal(result.code, 1);
});

test("a read-only part, dead while running, runs again: there is no merge that proves the outcome", async () => {
  const execution = await firstRun([readerPart("a"), writerPart("b")], { script: { b: { throws: "fell" } } });
  await asDeadProcess(execution, (part) => { if (part.id === "a") part.state = "running"; });
  const { states, fake, result } = await resume(execution, { script: { b: { files: { "b/y.txt": "2" } } } });
  assert.deepEqual(states, { a: "done", b: "done" });
  assert.deepEqual([...fake.state.calls].sort(), ["a", "b"]);
  assert.equal(result.code, 0);
});

test("two resumes in sequence: both stay in the record, with each one's previous situation, and the notes do not repeat", async () => {
  const execution = await firstRun([writerPart("a", { files: ["a/"] }), writerPart("b")], { script: { a: { files: { "a/x.txt": "1" } }, b: { throws: "fell" } } });
  const first = await resume(execution, { script: { b: { throws: "fell again" } } });
  assert.equal(first.result.code, 1);
  const { result, record } = await resume(execution, { script: { b: { files: { "b/y.txt": "2" } } } });
  assert.equal(result.code, 0);
  assert.deepEqual(record.resumes.map((resumption) => resumption.previousStatus), ["incomplete", "incomplete"]);
  assert.equal(new Set(record.notes).size, record.notes.length);
});

test("the notes from the previous round stay in the record after the resume", async () => {
  const execution = await firstRun([writerPart("a", { review: true }), writerPart("b")], { script: { a: { files: { "a/x.txt": "1" } }, b: { throws: "fell" } } });
  const previous = (await readRecord(execution.folder)).notes;
  assert.ok(previous.length > 0, "the first record has the note about the kept worktree");
  const { record } = await resume(execution);
  for (const note of previous.filter((note) => note.startsWith("a:"))) assert.ok(record.notes.includes(note));
});
