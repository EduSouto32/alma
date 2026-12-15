import assert from "node:assert/strict";
import { after, test } from "node:test";
import { GitError } from "../worktrees/gitError.mjs";
import { runGit } from "../worktrees/runGit.mjs";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";
import { localBranchExists } from "./localBranchExists.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.limpar())));

test("diz que a branch existe e que não existe, com um repositório real", async () => {
  const repo = await createRepositoryForTest();
  repos.push(repo);
  await runGit(["branch", "soul-agents/x/_integracao"], { cwd: repo.raiz });
  assert.equal(await localBranchExists({ raizDoRepo: repo.raiz, branch: "soul-agents/x/_integracao" }), true);
  assert.equal(await localBranchExists({ raizDoRepo: repo.raiz, branch: "soul-agents/y/_integracao" }), false);
});

test("só a saída 1 do git é 'não existe'; outra falha sobe", async () => {
  const falhaCom = (code) => async () => { throw new GitError("falhou", { cause: { code } }); };
  assert.equal(await localBranchExists({ raizDoRepo: "x", branch: "b", git: falhaCom(1) }), false);
  await assert.rejects(localBranchExists({ raizDoRepo: "x", branch: "b", git: falhaCom(128) }), GitError);
  await assert.rejects(localBranchExists({ raizDoRepo: "x", branch: "b", git: async () => { throw new TypeError("outro"); } }), TypeError);
});
