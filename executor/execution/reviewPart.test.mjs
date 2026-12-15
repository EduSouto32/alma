import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { recordPartWork } from "../worktrees/recordPartWork.mjs";
import { ExecutionError } from "./executionError.mjs";
import { runPlan } from "./runPlan.mjs";
import { createFakeAdapter, createRepositoryWithCheck, createFakeReviewer, writerPart, testPlan, verdict } from "./executionForTest.mjs";
import { readRecord } from "./readRecord.mjs";
import { runCheck as realCheck } from "./runCheck.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.clean())));

const finding = { file: "a/x.txt", line: 3, defect: "does not validate the input", fix: "validate", blocks: true };
const observation = { file: "a/x.txt", line: null, defect: "name little light", fix: "rename", blocks: false };
const SHA = /^[0-9a-f]{40}$/;
const branchCommit = async ({ repo, result }) => (await runGit(["rev-parse", `refs/heads/soul-agents/${result.id}/a`], { cwd: repo.root })).trim();
const partA = (changes = {}) => writerPart("a", { review: true, ...changes });
const scriptOfA = (fix) => ({ a: { files: { "a/x.txt": "1" }, ...(fix && { fix }) } });

async function run(parts, { script, responses, fakeReviewer = createFakeReviewer(responses), ...options }) {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  const fake = createFakeAdapter(script);
  const result = await runPlan({
    plan: testPlan(parts),
    repoRoot: repo.root,
    tempFolder: repo.tempFolder,
    executionsFolder: repo.executionsFolder,
    adapters: { gemini: fake.adapter, implementer: fake.adapter },
    base: "main",
    readQuota: async () => "normal",
    reviewer: fakeReviewer.reviewer,
    ...options,
  });
  const record = await readRecord(result.executionFolder);
  const part = record.parts.find((item) => item.id === "a");
  const filesInIntegration = (await runGit(["ls-tree", "-r", "--name-only", result.integrationBranch], { cwd: repo.root })).split("\n");
  const worktree = path.join(path.dirname(repo.root), "repo.worktrees", result.id, "a");
  return { repo, fake, fakeReviewer, result, record, part, filesInIntegration, worktree };
}

test("green check: writes the part's diff to logs/ and calls the reviewer in normal mode; PASSED merges as a common part", async () => {
  const { part, fakeReviewer, filesInIntegration, worktree, result } = await run([partA()], {
    script: scriptOfA(), responses: [verdict("PASSED", [], "load real")],
  });
  assert.equal(part.state, "done");
  assert.equal(result.code, 0);
  assert.ok(filesInIntegration.includes("a/x.txt"));
  assert.equal(existsSync(worktree), false);
  const { request } = fakeReviewer.calls[0];
  assert.equal(request.mode, "normal");
  assert.deepEqual(request.previousFindings, []);
  assert.match(request.diff, /\+\+\+ b\/a\/x\.txt/);
  assert.doesNotMatch(request.diff, /\u001b\[/, "no color");
  const diffLog = path.join(result.executionFolder, "logs", "a-t1.diff");
  assert.equal(await readFile(diffLog, "utf8"), request.diff);
  assert.match(part.summary, /review: PASSED/);
  assert.match(part.summary, /not checked: load real/);
});

test("a role with mandatory review goes in adversarial mode", async () => {
  const { fakeReviewer, part } = await run([partA({ role: "rule" })], { script: scriptOfA(), responses: [verdict("PASSED")] });
  assert.equal(fakeReviewer.calls[0].request.mode, "adversarial");
  assert.equal(part.state, "done");
});

test("FAILED: a fix by the same adapter with the findings, check again and re-review of the fix's diff only; PASSED merges", async () => {
  const { part, fake, fakeReviewer, filesInIntegration, result } = await run([partA()], {
    script: scriptOfA({ files: { "a/y.txt": "2" } }),
    responses: [verdict("FAILED", [finding]), verdict("PASSED")],
  });
  assert.equal(part.state, "done");
  assert.deepEqual(fake.state.fixes, [[finding]]);
  assert.equal(fakeReviewer.calls.length, 2);
  const { request } = fakeReviewer.calls[1];
  assert.equal(request.mode, "re-review");
  assert.deepEqual(request.previousFindings, [finding]);
  assert.match(request.diff, /a\/y\.txt/);
  assert.doesNotMatch(request.diff, /a\/x\.txt/, "only the fix's diff");
  assert.ok(filesInIntegration.includes("a/x.txt") && filesInIntegration.includes("a/y.txt"));
  const logs = path.join(result.executionFolder, "logs");
  assert.ok(existsSync(path.join(logs, "a-t1.diff")) && existsSync(path.join(logs, "a-t1.fix.diff")), "the fix does not overwrite the first round's diff");
  assert.match(part.summary, /review: FAILED\n- a\/x\.txt:3 does not validate the input/);
  assert.match(part.summary, /re-review: PASSED/);
});

test("a fix that changes nothing, or that the re-review does not approve: awaiting-review with the branch and worktree kept", async () => {
  const unchanged = await run([partA()], { script: scriptOfA({}), responses: [verdict("FAILED", [finding])] });
  assert.equal(unchanged.part.state, "awaiting-review");
  assert.match(unchanged.part.summary, /fix: changed nothing/);
  assert.equal(unchanged.part.sha, await branchCommit(unchanged), "the sha is the commit recorded before the fix, which is the branch's");
  assert.equal(existsSync(unchanged.worktree), true);
  assert.ok(!unchanged.filesInIntegration.includes("a/x.txt"));

  for (const second of ["FAILED", "NOT_PROVEN"]) {
    const round = await run([partA()], {
      script: scriptOfA({ files: { "a/y.txt": "2" } }), responses: [verdict("FAILED", [finding]), verdict(second, [finding], "everything")],
    });
    const { part, filesInIntegration } = round;
    assert.equal(part.state, "awaiting-review");
    assert.match(part.summary, new RegExp(`re-review: ${second}`));
    assert.equal(part.sha, await branchCommit(round), "the sha is the fix's commit, the one re-reviewed");
    assert.ok(!filesInIntegration.includes("a/x.txt"));
  }
});

test("a fix that comes back BLOCKED, with a red check or with an error: blocked or failed, worktree kept", async () => {
  const blocked = await run([partA()], { script: scriptOfA({ status: "BLOCKED" }), responses: [verdict("FAILED", [finding])] });
  assert.equal(blocked.part.state, "blocked");
  assert.equal(existsSync(blocked.worktree), true);

  const red = await run([partA({ files: ["a/", "FAILURE.txt"] })], { script: scriptOfA({ files: { "FAILURE.txt": "x" } }), responses: [verdict("FAILED", [finding])], });
  assert.equal(red.part.state, "failed");
  assert.match(red.part.log, /a-t1\.fix\.check\.log$/, "the log is the fix's check, not the first round's");
  assert.equal(existsSync(red.worktree), true);

  const withError = await run([partA()], { script: scriptOfA({ throws: "agy fell" }), responses: [verdict("FAILED", [finding])] });
  assert.equal(withError.part.state, "failed");
  assert.match(withError.part.summary, /agy fell/);
  assert.match(withError.part.log, /a-t1\.fix\.agy\.log$/, "the log is the fix's, not the first round's");
});

test("NOT_PROVEN, reviewer error and invalid response: awaiting-review with the reason, nothing is merged", async () => {
  const notProven = await run([partA()], { script: scriptOfA(), responses: [verdict("NOT_PROVEN", [], "could not run it")] });
  assert.equal(notProven.part.state, "awaiting-review");
  assert.match(notProven.part.summary, /review: NOT_PROVEN[\s\S]*not checked: could not run it/);
  assert.match(notProven.part.sha, SHA);
  assert.ok(!notProven.filesInIntegration.includes("a/x.txt"));
  assert.equal(existsSync(notProven.worktree), true);
  const branch = `soul-agents/${notProven.result.id}/a`;
  const onBranch = await runGit(["show", `refs/heads/${branch}:a/x.txt`], { cwd: notProven.repo.root });
  assert.equal(onBranch, "1", "the part's exact branch keeps the recorded work");
  const all = (await runGit(["for-each-ref", "--format=%(refname:short)", "refs/heads/soul-agents/"], { cwd: notProven.repo.root })).split("\n");
  assert.ok(all.includes(branch));

  const withError = await run([partA()], { script: scriptOfA(), responses: [new Error("reviewer outside do ar")] });
  assert.equal(withError.part.state, "awaiting-review");
  assert.match(withError.part.summary, /reviewer error \(normal\): Error: reviewer outside do ar/);
  assert.match(withError.part.sha, SHA);

  const invalid = await run([partA()], { script: scriptOfA(), responses: [{ verdict: "MAYBE" }] });
  assert.equal(invalid.part.state, "awaiting-review");
  assert.match(invalid.part.summary, /invalid reviewer response/);
  assert.match(invalid.part.sha, SHA);
});

test("a part with no change at all: awaiting-review and the reviewer is not even called", async () => {
  const { part, fakeReviewer } = await run([partA()], { script: {}, responses: [verdict("PASSED")] });
  assert.equal(part.state, "awaiting-review");
  assert.match(part.summary, /the part changed nothing/);
  assert.match(part.sha, SHA);
  assert.equal(fakeReviewer.calls.length, 0);
});

test("red check in the first round: failed and the reviewer is not called", async () => {
  const { part, fakeReviewer } = await run([partA()], { script: { a: { files: { "FAILURE.txt": "x" } } }, responses: [verdict("PASSED")] });
  assert.equal(part.state, "failed");
  assert.equal(fakeReviewer.calls.length, 0);
});

test("interruption during the reviewer: the part is interrupted and nothing is merged", async () => {
  const controller = new AbortController();
  const { part, result, filesInIntegration } = await run([partA()], {
    script: scriptOfA(),
    responses: [async () => { controller.abort(); throw new Error("aborted"); }],
    signal: controller.signal,
  });
  assert.equal(part.state, "failed");
  assert.match(part.summary, /^interrupted/);
  assert.equal(result.status, "interrupted");
  assert.ok(!filesInIntegration.includes("a/x.txt"));
});

test("interruption during the fix: the part is interrupted", async () => {
  const controller = new AbortController();
  const { part, fakeReviewer } = await run([partA()], {
    script: scriptOfA({ onRun: async () => controller.abort() }),
    responses: [verdict("FAILED", [finding]), verdict("PASSED")],
    signal: controller.signal,
  });
  assert.equal(part.state, "failed");
  assert.match(part.summary, /interrupted/);
  assert.equal(fakeReviewer.calls.length, 1);
});

test("plan with review: true and no reviewer: refused before creating anything", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  await assert.rejects(
    runPlan({
      plan: testPlan([partA()]),
      repoRoot: repo.root,
      tempFolder: repo.tempFolder,
      executionsFolder: repo.executionsFolder,
      adapters: { gemini: createFakeAdapter().adapter },
      base: "main",
    }),
    (error) => error instanceof ExecutionError && /no reviewer was configured/.test(error.message) && /a/.test(error.message),
  );
  assert.equal(existsSync(repo.executionsFolder), false);
  assert.equal((await runGit(["branch", "--list", "soul-agents/*"], { cwd: repo.root })).trim(), "");
});

const commitAt = (folder, message) =>
  runGit(["-c", "user.name=intruder", "-c", "user.email=intruder@example.com", "commit", "--allow-empty", "-m", message], { cwd: folder });

test("red check after the record: failed, and the recorded commit stays in the record for the resume", async () => {
  const { part } = await run([partA({ files: ["FAILURE.txt"] })], { script: { a: { files: { "FAILURE.txt": "x" } } }, responses: [verdict("PASSED")] });
  assert.equal(part.state, "failed");
  assert.match(part.sha, SHA);
});

test("the branch moved after the record (commit during the review): does not merge what was not reviewed; with review it stays awaiting-review", async () => {
  const { part, filesInIntegration, worktree, result, repo } = await run([partA()], {
    script: scriptOfA(),
    responses: [async (_request, { folder }) => { await commitAt(folder, "after do record"); return verdict("PASSED"); }],
  });
  assert.equal(part.state, "awaiting-review");
  assert.match(part.summary, /not merged: the branch soul-agents\/.* is at/);
  assert.match(part.sha, SHA);
  assert.ok(!filesInIntegration.includes("a/x.txt"));
  assert.equal(existsSync(worktree), true);
  assert.ok((await runGit(["branch", "--list", `soul-agents/${result.id}/a`], { cwd: repo.root })).includes(`soul-agents/${result.id}/a`));
});

test("the branch moved after the record on a part without review: failed, worktree kept", async () => {
  const runCheck = async (data) => {
    const result = await realCheck(data);
    await commitAt(data.cwd, "commit from a leftover process");
    return result;
  };
  const { part, filesInIntegration, worktree } = await run([writerPart("a")], { script: scriptOfA(), responses: [], runCheck });
  assert.equal(part.state, "failed");
  assert.match(part.summary, /not merged/);
  assert.ok(!filesInIntegration.includes("a/x.txt"));
  assert.equal(existsSync(worktree), true);
});

test("before the fix the worktree returns to the recorded state: the junk the first check left does not become out of scope", async () => {
  const { part, filesInIntegration, fake } = await run([partA({ files: ["a/", "DIRTY.txt"] })], {
    script: scriptOfA({ files: { "a/y.txt": "2" } }),
    responses: [verdict("FAILED", [finding]), verdict("PASSED")],
  });
  assert.equal(fake.state.fixes.length, 1);
  assert.equal(part.state, "done", part.summary);
  assert.ok(!filesInIntegration.includes("junk.tmp"));
});

test("part already recorded (no new commit from the executor): the review runs and the recorded commit is merged", async () => {
  const recordBefore = async (folder) => {
    const base = (await runGit(["rev-parse", "HEAD"], { cwd: folder })).trim();
    await mkdir(path.join(folder, "a"), { recursive: true });
    await writeFile(path.join(folder, "a/x.txt"), "1");
    await recordPartWork({ folder, base, files: ["a/"], message: "part a\n\nDo a." });
  };
  const { part, fakeReviewer, filesInIntegration } = await run([partA()], {
    script: { a: { onRun: recordBefore } }, responses: [verdict("PASSED")],
  });
  assert.equal(fakeReviewer.calls.length, 1);
  assert.equal(part.state, "done");
  assert.ok(filesInIntegration.includes("a/x.txt"));
});

test("only the blocking findings go to the fix and to the re-review; the others stay in the summary as observations", async () => {
  const { part, fake, fakeReviewer } = await run([partA()], {
    script: scriptOfA({ files: { "a/y.txt": "2" } }),
    responses: [verdict("FAILED", [finding, observation]), verdict("PASSED", [observation], "load")],
  });
  assert.deepEqual(fake.state.fixes, [[finding]]);
  assert.deepEqual(fakeReviewer.calls[1].request.previousFindings, [finding]);
  assert.match(part.summary, /- observation: a\/x\.txt name little light/);
  assert.equal(part.state, "done", "PASSED with an observation and notChecked passes");
});

test("PASSED with a blocking finding, or FAILED with none: invalid response, awaiting-review, nothing merged", async () => {
  for (const response of [verdict("PASSED", [finding]), verdict("FAILED", [observation])]) {
    const { part, filesInIntegration, fake } = await run([partA()], { script: scriptOfA(), responses: [response] });
    assert.equal(part.state, "awaiting-review");
    assert.match(part.summary, /invalid reviewer response/);
    assert.ok(!filesInIntegration.includes("a/x.txt"));
    assert.deepEqual(fake.state.fixes, []);
  }
});
