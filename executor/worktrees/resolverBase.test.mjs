import assert from "node:assert/strict";
import { test } from "node:test";
import { ErroDeWorktree } from "./erroDeWorktree.mjs";
import { executarGit } from "./executarGit.mjs";
import { resolverBase } from "./resolverBase.mjs";
import { criarRepositorioParaTeste } from "./repositorioParaTeste.mjs";

async function comRepositorio(corpo) {
  const repo = await criarRepositorioParaTeste();
  try {
    await corpo(repo);
  } finally {
    await repo.limpar();
  }
}

test("resolve branch, HEAD, tag e SHA para o SHA do commit", () =>
  comRepositorio(async (repo) => {
    const git = (...a) => executarGit(a, { cwd: repo.raiz });
    const sha = (await git("rev-parse", "HEAD")).trim();
    await git("tag", "-a", "v1", "-m", "anotada");
    for (const base of ["main", "HEAD", "v1", sha, sha.slice(0, 8)]) {
      assert.equal(await resolverBase({ raizDoRepo: repo.raiz, base }), sha, base);
    }
  }));

test("recusa base vazia, inexistente e que parece opção do git", () =>
  comRepositorio(async (repo) => {
    for (const base of ["", "   ", null, undefined, "nao-existe", "--detach", "-f", "--help"]) {
      await assert.rejects(resolverBase({ raizDoRepo: repo.raiz, base }), ErroDeWorktree, String(base));
    }
  }));

test("passa --end-of-options ao git e deixa subir o erro que não é do git", async () => {
  let recebido;
  const gitFalso = async (argumentos) => { recebido = argumentos; return "abc\n"; };
  assert.equal(await resolverBase({ raizDoRepo: "/r", base: "main", git: gitFalso }), "abc");
  assert.deepEqual(recebido, ["rev-parse", "--verify", "--end-of-options", "main^{commit}"]);
  const inesperado = new Error("disco");
  await assert.rejects(resolverBase({ raizDoRepo: "/r", base: "main", git: async () => { throw inesperado; } }), (e) => e === inesperado);
});
