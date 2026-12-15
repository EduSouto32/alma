import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createIntegrationBranch } from "./createIntegrationBranch.mjs";
import { WorktreeError } from "./worktreeError.mjs";
import { runGit } from "./runGit.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

let repo;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.limpar());
const git = (...args) => runGit(args, { cwd: repo.raiz });

test("creates the branch at the base's SHA", async () => {
  const base = (await git("rev-parse", "HEAD")).trim();
  const { branch, sha } = await createIntegrationBranch({ raizDoRepo: repo.raiz, execucao: "exec-1", base });
  assert.equal(branch, "soul-agents/exec-1/_integracao");
  assert.equal(sha, base);
  assert.equal((await git("rev-parse", branch)).trim(), base);
});

test("coexists with a part's branch of the same execution", async () => {
  await createIntegrationBranch({ raizDoRepo: repo.raiz, execucao: "exec-2" });
  await git("branch", "soul-agents/exec-2/parte-a");
  assert.match(await git("branch", "--list", "soul-agents/exec-2/*"), /_integracao[\s\S]*parte-a|parte-a[\s\S]*_integracao/);
});

test("refuses when the branch already exists", async () => {
  await createIntegrationBranch({ raizDoRepo: repo.raiz, execucao: "exec-3" });
  await assert.rejects(createIntegrationBranch({ raizDoRepo: repo.raiz, execucao: "exec-3" }), (e) => e instanceof WorktreeError && /already exists/.test(e.message));
});

test("refuses a base that is not a commit", async () => {
  await assert.rejects(createIntegrationBranch({ raizDoRepo: repo.raiz, execucao: "exec-4", base: "nao-existe" }), WorktreeError);
});
