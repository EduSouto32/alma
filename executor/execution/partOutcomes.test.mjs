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
after(() => Promise.all(repos.map((repo) => repo.limpar())));

async function preparePart() {
  const repo = await createRepositoryForTest();
  repos.push(repo);
  const execucao = "exec-1";
  const { branch: branchDaIntegracao } = await createIntegrationBranch({ raizDoRepo: repo.raiz, execucao });
  const { pasta, branch } = await createWorktree({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao, parte: "a" });
  const base = (await runGit(["rev-parse", "HEAD"], { cwd: pasta })).trim();
  await writeFile(path.join(pasta, "b.txt"), "b\n");
  const { sha } = await recordPartWork({ pasta, base, arquivos: ["b.txt"], mensagem: "part a" });
  return { repo, sha, branchDaIntegracao, execucao, dados: { parte: { id: "a" }, worktree: { pasta, branch, base }, raizDoRepo: repo.raiz, branchDaIntegracao, execucao, pastaTemporaria: repo.pastaTemporaria } };
}

test("a merge that was done never becomes a failure: if cleaning the worktree throws after it, the part is ready with a note", async () => {
  const { repo, sha, dados, branchDaIntegracao } = await preparePart();
  let calls = 0;
  const filaDoGit = async (task) => {
    if (++calls === 2) throw new Error("pasta em uso");
    return task();
  };
  const outcome = await mergeAndComplete({ ...dados, filaDoGit }, "resumo", "log", sha);
  assert.equal(outcome.estado, "pronta");
  assert.match(outcome.nota, /the part is already in the integration, but the worktree was not removed: Error: pasta em uso/);
  assert.equal(await runGit(["show", `${branchDaIntegracao}:b.txt`], { cwd: repo.raiz }), "b\n");
});

test("a ready part's outcome carries the recorded sha", async () => {
  const { sha, dados } = await preparePart();
  const outcome = await mergeAndComplete({ ...dados, filaDoGit: (task) => task() }, "resumo", "log", sha);
  assert.equal(outcome.sha, sha);
});

test("branch outside the recorded sha: the not-merged outcome brings the reason to the part, without putting it in the summary as a field", async () => {
  const { dados, repo } = await preparePart();
  const outcome = await mergeAndComplete({ ...dados, parte: { id: "a", revisar: true }, filaDoGit: (task) => task() }, "resumo", "log", "0".repeat(40));
  assert.equal(outcome.estado, "aguardando-revisao");
  assert.match(outcome.motivo, /^the branch soul-agents\/.* is at .*, but the recorded and checked work is 0{40}$/);
  assert.ok(outcome.resumo.includes(`not merged: ${outcome.motivo}`));
  assert.equal("motivo" in (await mergeAndComplete({ ...dados, filaDoGit: (task) => task() }, "r", "l", (await runGit(["rev-parse", dados.worktree.branch], { cwd: repo.raiz })).trim())), false, "a merged part carries no reason");
});

test("awaiting review carries the sha when it exists and does not carry the key when it does not", () => {
  const dados = { parte: { id: "a" }, worktree: { pasta: "p", branch: "soul-agents/e/a" } };
  assert.equal(awaitingReview(dados, "r", "log", "abc").sha, "abc");
  assert.equal("sha" in awaitingReview(dados, "r", "log"), false);
});
