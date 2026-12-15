import assert from "node:assert/strict";
import { after, test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { mergePartIntoIntegration } from "../worktrees/mergePartIntoIntegration.mjs";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";
import { readMergesInIntegration } from "./readMergesInIntegration.mjs";
import { partMergeMessage } from "./mergeMessage.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.limpar())));

async function repositorioComIntegracao() {
  const repo = await createRepositoryForTest();
  repos.push(repo);
  const git = (...argumentos) => runGit(argumentos, { cwd: repo.raiz });
  await git("branch", "integracao", "main");
  return { repo, git };
}

async function criarBranchDaParte(git, nome) {
  await git("checkout", "-q", "-b", nome, "main");
  await git("commit", "--allow-empty", "-q", "-m", `parte ${nome}`);
  await git("checkout", "-q", "main");
}

test("acha a parte juntada pelo commit de junção, e só ela", async () => {
  const { repo, git } = await repositorioComIntegracao();
  await criarBranchDaParte(git, "a");
  await mergePartIntoIntegration({ raizDoRepo: repo.raiz, branchDaIntegracao: "integracao", branchDaParte: "a", mensagem: partMergeMessage("a") });
  const achadas = await readMergesInIntegration({ raizDoRepo: repo.raiz, base: "main", branchDaIntegracao: "integracao", idsDasPartes: ["a", "b"] });
  assert.deepEqual([...achadas], ["a"]);
});

test("junção por outro autor, ou sem os dois pais, não conta", async () => {
  const { repo, git } = await repositorioComIntegracao();
  await git("checkout", "-q", "integracao");
  await git("commit", "--allow-empty", "-q", "-m", partMergeMessage("a"));
  await git("checkout", "-q", "-b", "lateral", "main");
  await git("commit", "--allow-empty", "-q", "-m", "lateral");
  await git("checkout", "-q", "integracao");
  await git("merge", "--no-ff", "-q", "-m", partMergeMessage("b"), "lateral");
  await git("checkout", "-q", "main");
  const achadas = await readMergesInIntegration({ raizDoRepo: repo.raiz, base: "main", branchDaIntegracao: "integracao", idsDasPartes: ["a", "b"] });
  assert.equal(achadas.size, 0);
});

test("sem nenhuma junção, devolve vazio", async () => {
  const { repo } = await repositorioComIntegracao();
  const achadas = await readMergesInIntegration({ raizDoRepo: repo.raiz, base: "main", branchDaIntegracao: "integracao", idsDasPartes: ["a"] });
  assert.equal(achadas.size, 0);
});
