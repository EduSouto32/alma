import assert from "node:assert/strict";
import { after, test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { mergePartIntoIntegration } from "../worktrees/mergePartIntoIntegration.mjs";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";
import { readMergesInIntegration } from "./readMergesInIntegration.mjs";
import { partMergeMessage } from "./mergeMessage.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.limpar())));

async function repoWithIntegration() {
  const repo = await createRepositoryForTest();
  repos.push(repo);
  const git = (...args) => runGit(args, { cwd: repo.raiz });
  await git("branch", "integracao", "main");
  return { repo, git };
}

async function createPartBranch(git, name) {
  await git("checkout", "-q", "-b", name, "main");
  await git("commit", "--allow-empty", "-q", "-m", `part ${name}`);
  await git("checkout", "-q", "main");
}

test("finds the part merged by the merge commit, and only it", async () => {
  const { repo, git } = await repoWithIntegration();
  await createPartBranch(git, "a");
  await mergePartIntoIntegration({ raizDoRepo: repo.raiz, branchDaIntegracao: "integracao", branchDaParte: "a", mensagem: partMergeMessage("a") });
  const found = await readMergesInIntegration({ raizDoRepo: repo.raiz, base: "main", branchDaIntegracao: "integracao", idsDasPartes: ["a", "b"] });
  assert.deepEqual([...found], ["a"]);
});

test("a merge by another author, or without the two parents, does not count", async () => {
  const { repo, git } = await repoWithIntegration();
  await git("checkout", "-q", "integracao");
  await git("commit", "--allow-empty", "-q", "-m", partMergeMessage("a"));
  await git("checkout", "-q", "-b", "lateral", "main");
  await git("commit", "--allow-empty", "-q", "-m", "lateral");
  await git("checkout", "-q", "integracao");
  await git("merge", "--no-ff", "-q", "-m", partMergeMessage("b"), "lateral");
  await git("checkout", "-q", "main");
  const found = await readMergesInIntegration({ raizDoRepo: repo.raiz, base: "main", branchDaIntegracao: "integracao", idsDasPartes: ["a", "b"] });
  assert.equal(found.size, 0);
});

test("without any merge, returns empty", async () => {
  const { repo } = await repoWithIntegration();
  const found = await readMergesInIntegration({ raizDoRepo: repo.raiz, base: "main", branchDaIntegracao: "integracao", idsDasPartes: ["a"] });
  assert.equal(found.size, 0);
});
