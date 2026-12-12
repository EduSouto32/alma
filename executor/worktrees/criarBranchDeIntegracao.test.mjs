import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { criarBranchDeIntegracao } from "./criarBranchDeIntegracao.mjs";
import { ErroDeWorktree } from "./erroDeWorktree.mjs";
import { executarGit } from "./executarGit.mjs";
import { criarRepositorioParaTeste } from "./repositorioParaTeste.mjs";

let repo;
before(async () => { repo = await criarRepositorioParaTeste(); });
after(() => repo.limpar());
const git = (...argumentos) => executarGit(argumentos, { cwd: repo.raiz });

test("cria a branch no SHA da base", async () => {
  const base = (await git("rev-parse", "HEAD")).trim();
  const { branch, sha } = await criarBranchDeIntegracao({ raizDoRepo: repo.raiz, execucao: "exec-1", base });
  assert.equal(branch, "alma/exec-1/_integracao");
  assert.equal(sha, base);
  assert.equal((await git("rev-parse", branch)).trim(), base);
});

test("convive com a branch de uma parte da mesma execução", async () => {
  await criarBranchDeIntegracao({ raizDoRepo: repo.raiz, execucao: "exec-2" });
  await git("branch", "alma/exec-2/parte-a");
  assert.match(await git("branch", "--list", "alma/exec-2/*"), /_integracao[\s\S]*parte-a|parte-a[\s\S]*_integracao/);
});

test("recusa quando a branch já existe", async () => {
  await criarBranchDeIntegracao({ raizDoRepo: repo.raiz, execucao: "exec-3" });
  await assert.rejects(criarBranchDeIntegracao({ raizDoRepo: repo.raiz, execucao: "exec-3" }), (e) => e instanceof ErroDeWorktree && /já existe/.test(e.message));
});

test("recusa base que não é commit", async () => {
  await assert.rejects(criarBranchDeIntegracao({ raizDoRepo: repo.raiz, execucao: "exec-4", base: "nao-existe" }), ErroDeWorktree);
});
