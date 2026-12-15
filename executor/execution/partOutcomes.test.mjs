import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { createIntegrationBranch } from "../worktrees/createIntegrationBranch.mjs";
import { createWorktree } from "../worktrees/createWorktree.mjs";
import { runGit } from "../worktrees/runGit.mjs";
import { recordPartWork } from "../worktrees/recordPartWork.mjs";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";
import { awaitingReview, mergeAndComplete } from "./partOutcomes.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.clean())));

async function preparePart() {
  const repo = await createRepositoryForTest();
  repos.push(repo);
  const execution = "exec-1";
  const { branch: integrationBranch } = await createIntegrationBranch({ repoRoot: repo.root, execution });
  const { folder, branch } = await createWorktree({ repoRoot: repo.root, tempFolder: repo.tempFolder, execution, part: "a" });
  const base = (await runGit(["rev-parse", "HEAD"], { cwd: folder })).trim();
  await writeFile(path.join(folder, "b.txt"), "b\n");
  const { sha } = await recordPartWork({ folder, base, files: ["b.txt"], message: "part a" });
  return { repo, sha, integrationBranch, execution, data: { part: { id: "a" }, worktree: { folder, branch, base }, repoRoot: repo.root, integrationBranch, execution, tempFolder: repo.tempFolder } };
}

test("a merge that was done never becomes a failure: if cleaning the worktree throws after it, the part is ready with a note", async () => {
  const { repo, sha, data, integrationBranch } = await preparePart();
  let calls = 0;
  const gitQueue = async (task) => {
    if (++calls === 2) throw new Error("folder em use");
    return task();
  };
  const outcome = await mergeAndComplete({ ...data, gitQueue }, "summary", "log", sha);
  assert.equal(outcome.state, "done");
  assert.match(outcome.note, /the part is already in the integration, but the worktree was not removed: Error: folder em use/);
  assert.equal(await runGit(["show", `${integrationBranch}:b.txt`], { cwd: repo.root }), "b\n");
});

test("a ready part's outcome carries the recorded sha", async () => {
  const { sha, data } = await preparePart();
  const outcome = await mergeAndComplete({ ...data, gitQueue: (task) => task() }, "summary", "log", sha);
  assert.equal(outcome.sha, sha);
});

test("branch outside the recorded sha: the not-merged outcome brings the reason to the part, without putting it in the summary as a field", async () => {
  const { data, repo } = await preparePart();
  const outcome = await mergeAndComplete({ ...data, part: { id: "a", review: true }, gitQueue: (task) => task() }, "summary", "log", "0".repeat(40));
  assert.equal(outcome.state, "awaiting-review");
  assert.match(outcome.reason, /^the branch soul-agents\/.* is at .*, but the recorded and checked work is 0{40}$/);
  assert.ok(outcome.summary.includes(`not merged: ${outcome.reason}`));
  assert.equal("reason" in (await mergeAndComplete({ ...data, gitQueue: (task) => task() }, "r", "l", (await runGit(["rev-parse", data.worktree.branch], { cwd: repo.root })).trim())), false, "a merged part carries no reason");
});

test("awaiting review carries the sha when it exists and does not carry the key when it does not", () => {
  const data = { part: { id: "a" }, worktree: { folder: "p", branch: "soul-agents/e/a" } };
  assert.equal(awaitingReview(data, "r", "log", "abc").sha, "abc");
  assert.equal("sha" in awaitingReview(data, "r", "log"), false);
});
