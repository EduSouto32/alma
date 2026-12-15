import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { approvePart } from "./approvePart.mjs";
import { ExecutionError } from "./executionError.mjs";
import { runPlan } from "./runPlan.mjs";
import { createFakeAdapter, createRepositoryWithCheck, createFakeReviewer, writerPart, testPlan, verdict } from "./executionForTest.mjs";
import { readRecord } from "./readRecord.mjs";
import { lockExecution } from "./lockExecution.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.clean())));

/** A real execution in which part "a" (review: true) ends in awaiting-review (reviewer NOT_PROVEN). */
async function executionAwaitingReview({ parts = [writerPart("a", { review: true })], script = { a: { files: { "a/x.txt": "1" } } } } = {}) {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  const result = await runPlan({
    plan: testPlan(parts),
    repoRoot: repo.root,
    tempFolder: repo.tempFolder,
    executionsFolder: repo.executionsFolder,
    adapters: { gemini: createFakeAdapter(script).adapter },
    base: "main",
    readQuota: async () => "normal",
    reviewer: createFakeReviewer([verdict("NOT_PROVEN", [], "could not run it")]).reviewer,
  });
  const approve = (changes = {}) => approvePart({
    repoRoot: repo.root, tempFolder: repo.tempFolder, executionsFolder: repo.executionsFolder, execution: result.id, part: "a", ...changes,
  });
  const worktree = path.join(path.dirname(repo.root), "repo.worktrees", result.id, "a");
  const partBranch = `soul-agents/${result.id}/a`;
  const record = () => readRecord(result.executionFolder);
  const inIntegration = async () => (await runGit(["ls-tree", "-r", "--name-only", result.integrationBranch], { cwd: repo.root })).split("\n");
  return { repo, result, approve, worktree, partBranch, record, inIntegration };
}

const partOf = async (record, id = "a") => (await record()).parts.find((part) => part.id === id);

test("approves the awaiting-review part: merges the recorded commit, marks it done, notes the approval and removes the worktree", async () => {
  const { approve, record, inIntegration, worktree, partBranch, repo, result } = await executionAwaitingReview();
  const before = await partOf(record);
  assert.equal(before.state, "awaiting-review");
  assert.ok(!(await inIntegration()).includes("a/x.txt"));

  const response = await approve({ now: () => new Date("2030-01-02T03:04:05.000Z") });
  assert.deepEqual(response, { approved: true, note: null });

  const afterApproval = await partOf(record);
  assert.equal(afterApproval.state, "done");
  assert.deepEqual(afterApproval.approval, { instant: "2030-01-02T03:04:05.000Z" });
  assert.equal(afterApproval.sha, before.sha);
  assert.match(afterApproval.summary, /NOT_PROVEN/);
  assert.match(afterApproval.summary, /approved by hand$/);
  assert.ok((await inIntegration()).includes("a/x.txt"));
  assert.equal(existsSync(worktree), false);
  assert.equal((await runGit(["branch", "--list", partBranch], { cwd: repo.root })).trim(), "");
  assert.equal(existsSync(path.join(result.executionFolder, "execution.lock")), false, "the lock is released");
});

test("a part that is not awaiting-review: refuses, stating the current state, and nothing changes", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  const result = await runPlan({
    plan: testPlan([writerPart("a", { review: true })]),
    repoRoot: repo.root, tempFolder: repo.tempFolder, executionsFolder: repo.executionsFolder,
    adapters: { gemini: createFakeAdapter({ a: { files: { "a/x.txt": "1" } } }).adapter },
    base: "main", readQuota: async () => "normal", reviewer: createFakeReviewer([verdict("PASSED")]).reviewer,
  });
  await assert.rejects(
    approvePart({ repoRoot: repo.root, tempFolder: repo.tempFolder, executionsFolder: repo.executionsFolder, execution: result.id, part: "a" }),
    (error) => error instanceof ExecutionError && /is done/.test(error.message),
  );
});

test("missing part and missing execution: ExecutionError", async () => {
  const { approve } = await executionAwaitingReview();
  await assert.rejects(approve({ part: "zzz" }), (error) => error instanceof ExecutionError && /"zzz" does not exist/.test(error.message));
  await assert.rejects(approve({ execution: "20990101-000000-does-not-exist" }), (error) => error instanceof ExecutionError && /does not exist/.test(error.message));
  await assert.rejects(approve({ execution: "../outside" }), ExecutionError);
});

test("the branch moved after the record: nothing is merged, the part stays in awaiting-review and the message says what to do", async () => {
  const { approve, record, inIntegration, worktree, partBranch, repo, result } = await executionAwaitingReview();
  const before = await partOf(record);
  await runGit(["-c", "user.name=x", "-c", "user.email=x@example.com", "commit", "--allow-empty", "-m", "afterApproval"], { cwd: worktree });
  const moved = (await runGit(["rev-parse", partBranch], { cwd: repo.root })).trim();
  assert.notEqual(moved, before.sha);

  const response = await approve();
  assert.equal(response.approved, false);
  assert.match(response.reason, /the branch .* is at/);
  assert.match(response.reason, /stays in awaiting-review/);
  assert.ok(response.reason.includes(before.sha), "says the recorded sha");
  assert.ok(response.reason.includes(`reset branch ${partBranch} to it in the worktree`));
  assert.ok(response.reason.includes(`node executor/resume.mjs ${result.id} --redo a`));
  const afterApproval = await partOf(record);
  assert.equal(afterApproval.state, "awaiting-review");
  assert.equal(afterApproval.approval, undefined);
  assert.ok(!(await inIntegration()).includes("a/x.txt"));
  assert.equal(existsSync(worktree), true);
});

test("conflict with the integration: nothing is merged and the part stays in awaiting-review", async () => {
  const { approve, record, inIntegration, worktree, result, repo } = await executionAwaitingReview();
  const before = await partOf(record);
  const otherFolder = path.join(path.dirname(repo.root), "other-in-integration");
  const git = (folder, ...args) => runGit(["-c", "user.name=x", "-c", "user.email=x@example.com", ...args], { cwd: folder });
  await git(repo.root, "worktree", "add", otherFolder, result.integrationBranch);
  await mkdir(path.join(otherFolder, "a"), { recursive: true });
  await writeFile(path.join(otherFolder, "a/x.txt"), "other content");
  await git(otherFolder, "add", ".");
  await git(otherFolder, "commit", "-m", "other");
  await git(repo.root, "worktree", "remove", otherFolder);

  const response = await approve();
  assert.equal(response.approved, false);
  assert.match(response.reason, /conflicts with .* in: a\/x\.txt/);
  assert.match(response.reason, /stays in awaiting-review/);
  assert.ok(response.reason.includes(`node executor/resume.mjs ${result.id} --redo a`));
  assert.doesNotMatch(response.reason, /Resolve/);
  const afterApproval = await partOf(record);
  assert.equal(afterApproval.state, "awaiting-review");
  assert.equal(afterApproval.sha, before.sha);
  assert.equal(await runGit(["show", `${result.integrationBranch}:a/x.txt`], { cwd: repo.root }), "other content");
  assert.ok((await inIntegration()).includes("a/x.txt"));
  assert.equal(existsSync(worktree), true);
});

test("second approval of the same part: refuses, because it is already done", async () => {
  const { approve } = await executionAwaitingReview();
  assert.equal((await approve()).approved, true);
  await assert.rejects(approve(), (error) => error instanceof ExecutionError && /is done/.test(error.message));
});

test("loose change in the worktree does not enter the merge: the part becomes done, the worktree stays and the note warns", async () => {
  const { approve, record, inIntegration, worktree } = await executionAwaitingReview();
  await writeFile(path.join(worktree, "loose.txt"), "not committed");
  const response = await approve();
  assert.equal(response.approved, true);
  assert.match(response.note, /worktree kept for inspection/);
  const afterApproval = await partOf(record);
  assert.equal(afterApproval.state, "done");
  assert.match(afterApproval.summary, /approved by hand\nworktree kept for inspection/);
  const files = await inIntegration();
  assert.ok(files.includes("a/x.txt"));
  assert.ok(!files.includes("loose.txt"));
  assert.equal(existsSync(path.join(worktree, "loose.txt")), true);
});

test("execution locked by another process: refuses without changing the record", async () => {
  const { approve, record, result, inIntegration } = await executionAwaitingReview();
  const lock = await lockExecution(result.executionFolder);
  try {
    await assert.rejects(approve(), (error) => error instanceof ExecutionError && /is already running/.test(error.message));
  } finally {
    await lock.release();
  }
  assert.equal((await partOf(record)).state, "awaiting-review");
  assert.ok(!(await inIntegration()).includes("a/x.txt"));
});

test("awaiting-review part without recorded worktree or commit: refuses", async () => {
  const { approve, result } = await executionAwaitingReview();
  const filePath = path.join(result.executionFolder, "execution.json");
  const record = JSON.parse(await readFile(filePath, "utf8"));
  record.parts[0].sha = null;
  await writeFile(filePath, JSON.stringify(record));
  await assert.rejects(approve(), (error) => error instanceof ExecutionError && /has no recorded worktree and commit/.test(error.message) && /resume\.mjs .* --redo a/.test(error.message));
});

test("the record write fails after the merge: the merge stays, the record stays in awaiting-review and the message points to resuming", async () => {
  const { approve, record, inIntegration, result } = await executionAwaitingReview();
  const diskFailure = new Error("disco full");
  await assert.rejects(
    approve({ write: async () => { throw diskFailure; } }),
    (error) => !(error instanceof ExecutionError)
      && error.message === `the part is already in the integration, but the record was not saved; run node executor/resume.mjs ${result.id}`
      && error.cause === diskFailure,
  );
  assert.ok((await inIntegration()).includes("a/x.txt"));
  assert.equal((await partOf(record)).state, "awaiting-review");
  assert.equal(existsSync(path.join(result.executionFolder, "execution.lock")), false, "the lock is released");
});
