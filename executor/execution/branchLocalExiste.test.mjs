import assert from "node:assert/strict";
import { after, test } from "node:test";
import { ErroDoGit } from "../worktrees/erroDoGit.mjs";
import { executarGit } from "../worktrees/executarGit.mjs";
import { criarRepositorioParaTeste } from "../worktrees/repositorioParaTeste.mjs";
import { branchLocalExiste } from "./branchLocalExiste.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.limpar())));

test("diz que a branch existe e que não existe, com um repositório real", async () => {
  const repo = await criarRepositorioParaTeste();
  repos.push(repo);
  await executarGit(["branch", "alma/x/_integracao"], { cwd: repo.raiz });
  assert.equal(await branchLocalExiste({ raizDoRepo: repo.raiz, branch: "alma/x/_integracao" }), true);
  assert.equal(await branchLocalExiste({ raizDoRepo: repo.raiz, branch: "alma/y/_integracao" }), false);
});

test("só a saída 1 do git é 'não existe'; outra falha sobe", async () => {
  const falhaCom = (code) => async () => { throw new ErroDoGit("falhou", { cause: { code } }); };
  assert.equal(await branchLocalExiste({ raizDoRepo: "x", branch: "b", git: falhaCom(1) }), false);
  await assert.rejects(branchLocalExiste({ raizDoRepo: "x", branch: "b", git: falhaCom(128) }), ErroDoGit);
  await assert.rejects(branchLocalExiste({ raizDoRepo: "x", branch: "b", git: async () => { throw new TypeError("outro"); } }), TypeError);
});
