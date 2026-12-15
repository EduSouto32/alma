import assert from "node:assert/strict";
import { after, test } from "node:test";
import { GitError } from "../worktrees/gitError.mjs";
import { runGit } from "../worktrees/runGit.mjs";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";
import { localBranchExists } from "./localBranchExists.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.limpar())));

test("says the branch exists and that it does not, with a real repository", async () => {
  const repo = await createRepositoryForTest();
  repos.push(repo);
  await runGit(["branch", "soul-agents/x/_integracao"], { cwd: repo.raiz });
  assert.equal(await localBranchExists({ raizDoRepo: repo.raiz, branch: "soul-agents/x/_integracao" }), true);
  assert.equal(await localBranchExists({ raizDoRepo: repo.raiz, branch: "soul-agents/y/_integracao" }), false);
});

test("only git exit 1 is 'does not exist'; any other failure propagates", async () => {
  const failingWith = (code) => async () => { throw new GitError("falhou", { cause: { code } }); };
  assert.equal(await localBranchExists({ raizDoRepo: "x", branch: "b", git: failingWith(1) }), false);
  await assert.rejects(localBranchExists({ raizDoRepo: "x", branch: "b", git: failingWith(128) }), GitError);
  await assert.rejects(localBranchExists({ raizDoRepo: "x", branch: "b", git: async () => { throw new TypeError("outro"); } }), TypeError);
});
