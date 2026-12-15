import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createIntegrationBranch } from "./createIntegrationBranch.mjs";
import { WorktreeError } from "./worktreeError.mjs";
import { runGit } from "./runGit.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

let repo;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.clean());
const git = (...args) => runGit(args, { cwd: repo.root });

test("creates the branch at the base's SHA", async () => {
  const base = (await git("rev-parse", "HEAD")).trim();
  const { branch, sha } = await createIntegrationBranch({ repoRoot: repo.root, execution: "exec-1", base });
  assert.equal(branch, "soul-agents/exec-1/_integration");
  assert.equal(sha, base);
  assert.equal((await git("rev-parse", branch)).trim(), base);
});

test("coexists with a part's branch of the same execution", async () => {
  await createIntegrationBranch({ repoRoot: repo.root, execution: "exec-2" });
  await git("branch", "soul-agents/exec-2/part-a");
  assert.match(await git("branch", "--list", "soul-agents/exec-2/*"), /_integration[\s\S]*part-a|part-a[\s\S]*_integration/);
});

test("refuses when the branch already exists", async () => {
  await createIntegrationBranch({ repoRoot: repo.root, execution: "exec-3" });
  await assert.rejects(createIntegrationBranch({ repoRoot: repo.root, execution: "exec-3" }), (e) => e instanceof WorktreeError && /already exists/.test(e.message));
});

test("refuses a base that is not a commit", async () => {
  await assert.rejects(createIntegrationBranch({ repoRoot: repo.root, execution: "exec-4", base: "does-not-exist" }), WorktreeError);
});
