import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { createIntegrationBranch } from "./createIntegrationBranch.mjs";
import { createWorktree } from "./createWorktree.mjs";
import { BranchOutsideRecordError } from "./branchOutsideRecordError.mjs";
import { MergeConflictError } from "./mergeConflictError.mjs";
import { WorktreeError } from "./worktreeError.mjs";
import { GitError } from "./gitError.mjs";
import { worktreeLocation } from "./worktreeLocation.mjs";
import { runGit } from "./runGit.mjs";
import { mergePartIntoIntegration } from "./mergePartIntoIntegration.mjs";
import { SOUL_AGENTS_IDENTITY } from "./soulAgentsIdentity.mjs";
import { recordPartWork } from "./recordPartWork.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

let repo;
let n = 0;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.clean());
const git = (...args) => runGit(args, { cwd: repo.root });

async function newExecution() {
  const execution = `exec-${++n}`;
  const { branch } = await createIntegrationBranch({ repoRoot: repo.root, execution });
  return { execution, integration: branch };
}

async function partWithFile(execution, part, file, content) {
  const { folder, branch } = await createWorktree({ repoRoot: repo.root, tempFolder: repo.tempFolder, execution, part });
  await writeFile(path.join(folder, file), content);
  const base = (await git("rev-parse", "main")).trim();
  await recordPartWork({ folder, base, files: [file], message: part });
  return branch;
}

const join = (integration, part) => mergePartIntoIntegration({ repoRoot: repo.root, integrationBranch: integration, partBranch: part, message: `joins ${part}` });

test("joins the part into the integration with two parents, without touching HEAD or the base", async () => {
  const { execution, integration } = await newExecution();
  const base = (await git("rev-parse", integration)).trim();
  const part = await partWithFile(execution, "part-a", "b.txt", "b\n");
  const result = await join(integration, part);
  assert.equal(result.merged, true);
  assert.equal((await git("rev-parse", integration)).trim(), result.sha);
  assert.equal((await git("rev-list", "--parents", "-n", "1", result.sha)).trim().split(" ").length, 3);
  assert.equal((await git("show", `${integration}:b.txt`)), "b\n");
  assert.equal((await git("rev-parse", "main")).trim(), base);
});

test("part branch without a new commit: nothing to join", async () => {
  const { execution, integration } = await newExecution();
  const { branch } = await createWorktree({ repoRoot: repo.root, tempFolder: repo.tempFolder, execution, part: "part-a" });
  const previous = (await git("rev-parse", integration)).trim();
  assert.deepEqual(await join(integration, branch), { merged: false });
  assert.equal((await git("rev-parse", integration)).trim(), previous);
});

test("joining the same part again does nothing", async () => {
  const { execution, integration } = await newExecution();
  const part = await partWithFile(execution, "part-a", "b.txt", "b\n");
  await join(integration, part);
  assert.deepEqual(await join(integration, part), { merged: false });
});

test("conflict: typed error with the files and the integration stays as it was", async () => {
  const { execution, integration } = await newExecution();
  const a = await partWithFile(execution, "part-a", "a.txt", "version a\n");
  const b = await partWithFile(execution, "part-b", "a.txt", "version b\n");
  await join(integration, a);
  const previous = (await git("rev-parse", integration)).trim();
  await assert.rejects(join(integration, b), (e) => e instanceof MergeConflictError && e.files.join() === "a.txt");
  assert.equal((await git("rev-parse", integration)).trim(), previous);
});

test("two concurrent joins: both get in", async () => {
  const { execution, integration } = await newExecution();
  const a = await partWithFile(execution, "part-a", "b.txt", "b\n");
  const b = await partWithFile(execution, "part-b", "c.txt", "c\n");
  const [ra, rb] = await Promise.all([join(integration, a), join(integration, b)]);
  assert.equal(ra.merged && rb.merged, true);
  assert.equal(await git("show", `${integration}:b.txt`), "b\n");
  assert.equal(await git("show", `${integration}:c.txt`), "c\n");
});

test("if the integration moves in the middle, it rereads and tries again", async () => {
  const { execution, integration } = await newExecution();
  const a = await partWithFile(execution, "part-a", "b.txt", "b\n");
  const b = await partWithFile(execution, "part-b", "c.txt", "c\n");
  let first = true;
  const gitThatAdvances = async (args, options) => {
    if (first && args[0] === "update-ref") {
      first = false;
      await join(integration, a); // another part joins before this one's update-ref
    }
    return runGit(args, options);
  };
  const r = await mergePartIntoIntegration({ repoRoot: repo.root, integrationBranch: integration, partBranch: b, message: "joins b", git: gitThatAdvances });
  assert.equal(r.merged, true);
  assert.equal(await git("show", `${integration}:b.txt`), "b\n");
  assert.equal(await git("show", `${integration}:c.txt`), "c\n");
});

async function emptyCommitOn(integration) {
  const current = (await git("rev-parse", integration)).trim();
  return (await git(...SOUL_AGENTS_IDENTITY, "commit-tree", `${current}^{tree}`, "-p", current, "-m", "other")).trim();
}

test("gives up with an error after the attempt limit when the integration keeps moving", async () => {
  const { execution, integration } = await newExecution();
  const a = await partWithFile(execution, "part-a", "b.txt", "b\n");
  const contention = async (args, options) => {
    if (args[0] === "update-ref") await git("update-ref", `refs/heads/${integration}`, await emptyCommitOn(integration));
    return runGit(args, options);
  };
  await assert.rejects(
    mergePartIntoIntegration({ repoRoot: repo.root, integrationBranch: integration, partBranch: a, message: "m", attemptLimit: 3, git: contention, wait: async () => {} }),
    (e) => e instanceof GitError && /3 attempts/.test(e.message),
  );
});

test("an update-ref failure that is not a race rises at once, without retrying", async () => {
  const { execution, integration } = await newExecution();
  const a = await partWithFile(execution, "part-a", "b.txt", "b\n");
  const original = new GitError("disk full");
  let calls = 0;
  const failing = (args, options) => {
    if (args[0] !== "update-ref") return runGit(args, options);
    calls += 1;
    return Promise.reject(original);
  };
  await assert.rejects(mergePartIntoIntegration({ repoRoot: repo.root, integrationBranch: integration, partBranch: a, message: "m", git: failing }), (e) => e === original);
  assert.equal(calls, 1);
});

test("nine concurrent joins: all get in", async () => {
  const { execution, integration } = await newExecution();
  const parts = [];
  for (let i = 1; i <= 9; i++) parts.push(await partWithFile(execution, `part-${i}`, `f${i}.txt`, `${i}\n`));
  const results = await Promise.all(parts.map((part) => join(integration, part)));
  assert.equal(results.every((r) => r.merged), true);
  for (let i = 1; i <= 9; i++) assert.equal(await git("show", `${integration}:f${i}.txt`), `${i}\n`);
});

test("nonexistent integration: typed error", async () => {
  const { execution } = await newExecution();
  const part = await partWithFile(execution, "part-a", "b.txt", "b\n");
  await assert.rejects(join("soul-agents/does-not-exist/_integration", part), (e) => e instanceof WorktreeError && /does not exist/.test(e.message));
});

test("nonexistent part branch: typed error", async () => {
  const { integration } = await newExecution();
  await assert.rejects(join(integration, "soul-agents/x/part-z"), (e) => e instanceof WorktreeError && /does not exist/.test(e.message));
});

test("with the recorded sha: joins that commit; if the branch moved afterward, refuses with a typed error and does not join", async () => {
  const { execution, integration } = await newExecution();
  const part = await partWithFile(execution, "part-a", "b.txt", "b\n");
  const recorded = (await git("rev-parse", part)).trim();
  const previous = (await git("rev-parse", integration)).trim();
  const worktree = worktreeLocation({ repoRoot: repo.root, execution, part: "part-a", tempFolder: repo.tempFolder }).folder;
  await writeFile(path.join(worktree, "intruder.txt"), "i\n");
  await runGit(["add", "."], { cwd: worktree });
  await runGit([...SOUL_AGENTS_IDENTITY, "commit", "-m", "after the record"], { cwd: worktree });
  await assert.rejects(
    mergePartIntoIntegration({ repoRoot: repo.root, integrationBranch: integration, partBranch: part, partSha: recorded, message: "joins" }),
    (error) => error instanceof BranchOutsideRecordError && error.recorded === recorded,
  );
  assert.equal((await git("rev-parse", integration)).trim(), previous);
});

test("with the recorded sha and the branch at it: joins", async () => {
  const { execution, integration } = await newExecution();
  const part = await partWithFile(execution, "part-a", "b.txt", "b\n");
  const recorded = (await git("rev-parse", part)).trim();
  const result = await mergePartIntoIntegration({ repoRoot: repo.root, integrationBranch: integration, partBranch: part, partSha: recorded, message: "joins" });
  assert.equal(result.merged, true);
  assert.equal((await git("show", `${integration}:b.txt`)), "b\n");
});
