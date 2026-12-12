import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { criarBranchDeIntegracao } from "../worktrees/criarBranchDeIntegracao.mjs";
import { criarWorktree } from "../worktrees/criarWorktree.mjs";
import { executarGit } from "../worktrees/executarGit.mjs";
import { registrarTrabalhoDaParte } from "../worktrees/registrarTrabalhoDaParte.mjs";
import { criarRepositorioParaTeste } from "../worktrees/repositorioParaTeste.mjs";
import { aguardandoRevisao, juntarEConcluir } from "./desfechosDaParte.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.limpar())));

async function prepararParte() {
  const repo = await criarRepositorioParaTeste();
  repos.push(repo);
  const execucao = "exec-1";
  const { branch: branchDaIntegracao } = await criarBranchDeIntegracao({ raizDoRepo: repo.raiz, execucao });
  const { pasta, branch } = await criarWorktree({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao, parte: "a" });
  const base = (await executarGit(["rev-parse", "HEAD"], { cwd: pasta })).trim();
  await writeFile(path.join(pasta, "b.txt"), "b\n");
  const { sha } = await registrarTrabalhoDaParte({ pasta, base, arquivos: ["b.txt"], mensagem: "parte a" });
  return { repo, sha, branchDaIntegracao, execucao, dados: { parte: { id: "a" }, worktree: { pasta, branch, base }, raizDoRepo: repo.raiz, branchDaIntegracao, execucao, pastaTemporaria: repo.pastaTemporaria } };
}

test("junção feita nunca vira falha: se a limpeza do worktree lança depois dela, a parte é pronta com nota", async () => {
  const { repo, sha, dados, branchDaIntegracao } = await prepararParte();
  let chamadas = 0;
  const filaDoGit = async (tarefa) => {
    if (++chamadas === 2) throw new Error("pasta em uso");
    return tarefa();
  };
  const desfecho = await juntarEConcluir({ ...dados, filaDoGit }, "resumo", "log", sha);
  assert.equal(desfecho.estado, "pronta");
  assert.match(desfecho.nota, /já está na integração, mas o worktree não saiu: Error: pasta em uso/);
  assert.equal(await executarGit(["show", `${branchDaIntegracao}:b.txt`], { cwd: repo.raiz }), "b\n");
});

test("o desfecho de parte pronta leva o sha registrado", async () => {
  const { sha, dados } = await prepararParte();
  const desfecho = await juntarEConcluir({ ...dados, filaDoGit: (tarefa) => tarefa() }, "resumo", "log", sha);
  assert.equal(desfecho.sha, sha);
});

test("aguardando-revisao leva o sha quando existe e não leva a chave quando não existe", () => {
  const dados = { parte: { id: "a" }, worktree: { pasta: "p", branch: "alma/e/a" } };
  assert.equal(aguardandoRevisao(dados, "r", "log", "abc").sha, "abc");
  assert.equal("sha" in aguardandoRevisao(dados, "r", "log"), false);
});
