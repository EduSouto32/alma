import assert from "node:assert/strict";
import { test } from "node:test";
import { WorktreeError } from "./worktreeError.mjs";
import { runGit } from "./runGit.mjs";
import { resolveBase } from "./resolveBase.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

async function comRepositorio(corpo) {
  const repo = await createRepositoryForTest();
  try {
    await corpo(repo);
  } finally {
    await repo.limpar();
  }
}

test("resolve branch, HEAD, tag e SHA para o SHA do commit", () =>
  comRepositorio(async (repo) => {
    const git = (...a) => runGit(a, { cwd: repo.raiz });
    const sha = (await git("rev-parse", "HEAD")).trim();
    await git("tag", "-a", "v1", "-m", "anotada");
    for (const base of ["main", "HEAD", "v1", sha, sha.slice(0, 8)]) {
      assert.equal(await resolveBase({ raizDoRepo: repo.raiz, base }), sha, base);
    }
  }));

test("recusa base vazia, inexistente e que parece opção do git", () =>
  comRepositorio(async (repo) => {
    for (const base of ["", "   ", null, undefined, "nao-existe", "--detach", "-f", "--help"]) {
      await assert.rejects(resolveBase({ raizDoRepo: repo.raiz, base }), WorktreeError, String(base));
    }
  }));

test("passa --end-of-options ao git e deixa subir o erro que não é do git", async () => {
  let recebido;
  const gitFalso = async (argumentos) => { recebido = argumentos; return "abc\n"; };
  assert.equal(await resolveBase({ raizDoRepo: "/r", base: "main", git: gitFalso }), "abc");
  assert.deepEqual(recebido, ["rev-parse", "--verify", "--end-of-options", "main^{commit}"]);
  const inesperado = new Error("disco");
  await assert.rejects(resolveBase({ raizDoRepo: "/r", base: "main", git: async () => { throw inesperado; } }), (e) => e === inesperado);
});
