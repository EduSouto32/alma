import assert from "node:assert/strict";
import { after, test } from "node:test";
import { executarGit } from "../worktrees/executarGit.mjs";
import { juntarParteNaIntegracao } from "../worktrees/juntarParteNaIntegracao.mjs";
import { criarRepositorioParaTeste } from "../worktrees/repositorioParaTeste.mjs";
import { lerJuncoesNaIntegracao } from "./lerJuncoesNaIntegracao.mjs";
import { mensagemDaJuncaoDaParte } from "./mensagemDaJuncao.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.limpar())));

async function repositorioComIntegracao() {
  const repo = await criarRepositorioParaTeste();
  repos.push(repo);
  const git = (...argumentos) => executarGit(argumentos, { cwd: repo.raiz });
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
  await juntarParteNaIntegracao({ raizDoRepo: repo.raiz, branchDaIntegracao: "integracao", branchDaParte: "a", mensagem: mensagemDaJuncaoDaParte("a") });
  const achadas = await lerJuncoesNaIntegracao({ raizDoRepo: repo.raiz, base: "main", branchDaIntegracao: "integracao", idsDasPartes: ["a", "b"] });
  assert.deepEqual([...achadas], ["a"]);
});

test("junção por outro autor, ou sem os dois pais, não conta", async () => {
  const { repo, git } = await repositorioComIntegracao();
  await git("checkout", "-q", "integracao");
  await git("commit", "--allow-empty", "-q", "-m", mensagemDaJuncaoDaParte("a"));
  await git("checkout", "-q", "-b", "lateral", "main");
  await git("commit", "--allow-empty", "-q", "-m", "lateral");
  await git("checkout", "-q", "integracao");
  await git("merge", "--no-ff", "-q", "-m", mensagemDaJuncaoDaParte("b"), "lateral");
  await git("checkout", "-q", "main");
  const achadas = await lerJuncoesNaIntegracao({ raizDoRepo: repo.raiz, base: "main", branchDaIntegracao: "integracao", idsDasPartes: ["a", "b"] });
  assert.equal(achadas.size, 0);
});

test("sem nenhuma junção, devolve vazio", async () => {
  const { repo } = await repositorioComIntegracao();
  const achadas = await lerJuncoesNaIntegracao({ raizDoRepo: repo.raiz, base: "main", branchDaIntegracao: "integracao", idsDasPartes: ["a"] });
  assert.equal(achadas.size, 0);
});
