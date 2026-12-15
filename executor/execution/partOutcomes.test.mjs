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

async function prepararParte() {
  const repo = await createRepositoryForTest();
  repos.push(repo);
  const execucao = "exec-1";
  const { branch: branchDaIntegracao } = await createIntegrationBranch({ raizDoRepo: repo.raiz, execucao });
  const { pasta, branch } = await createWorktree({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao, parte: "a" });
  const base = (await runGit(["rev-parse", "HEAD"], { cwd: pasta })).trim();
  await writeFile(path.join(pasta, "b.txt"), "b\n");
  const { sha } = await recordPartWork({ pasta, base, arquivos: ["b.txt"], mensagem: "parte a" });
  return { repo, sha, branchDaIntegracao, execucao, dados: { parte: { id: "a" }, worktree: { pasta, branch, base }, raizDoRepo: repo.raiz, branchDaIntegracao, execucao, pastaTemporaria: repo.pastaTemporaria } };
}

test("junção feita nunca vira falha: se a limpeza do worktree lança depois dela, a parte é pronta com nota", async () => {
  const { repo, sha, dados, branchDaIntegracao } = await prepararParte();
  let chamadas = 0;
  const filaDoGit = async (tarefa) => {
    if (++chamadas === 2) throw new Error("pasta em uso");
    return tarefa();
  };
  const desfecho = await mergeAndComplete({ ...dados, filaDoGit }, "resumo", "log", sha);
  assert.equal(desfecho.estado, "pronta");
  assert.match(desfecho.nota, /já está na integração, mas o worktree não saiu: Error: pasta em uso/);
  assert.equal(await runGit(["show", `${branchDaIntegracao}:b.txt`], { cwd: repo.raiz }), "b\n");
});

test("o desfecho de parte pronta leva o sha registrado", async () => {
  const { sha, dados } = await prepararParte();
  const desfecho = await mergeAndComplete({ ...dados, filaDoGit: (tarefa) => tarefa() }, "resumo", "log", sha);
  assert.equal(desfecho.sha, sha);
});

test("branch fora do sha registrado: o desfecho não juntado traz o motivo à parte, sem pô-lo no resumo como campo", async () => {
  const { dados, repo } = await prepararParte();
  const desfecho = await mergeAndComplete({ ...dados, parte: { id: "a", revisar: true }, filaDoGit: (tarefa) => tarefa() }, "resumo", "log", "0".repeat(40));
  assert.equal(desfecho.estado, "aguardando-revisao");
  assert.match(desfecho.motivo, /^a branch soul-agents\/.* está em .*, mas o trabalho registrado e conferido é 0{40}$/);
  assert.ok(desfecho.resumo.includes(`não juntada: ${desfecho.motivo}`));
  assert.equal("motivo" in (await mergeAndComplete({ ...dados, filaDoGit: (tarefa) => tarefa() }, "r", "l", (await runGit(["rev-parse", dados.worktree.branch], { cwd: repo.raiz })).trim())), false, "parte juntada não leva motivo");
});

test("aguardando-revisao leva o sha quando existe e não leva a chave quando não existe", () => {
  const dados = { parte: { id: "a" }, worktree: { pasta: "p", branch: "soul-agents/e/a" } };
  assert.equal(awaitingReview(dados, "r", "log", "abc").sha, "abc");
  assert.equal("sha" in awaitingReview(dados, "r", "log"), false);
});
