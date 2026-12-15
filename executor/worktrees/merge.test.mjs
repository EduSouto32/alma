import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { MergeConflictError } from "./mergeConflictError.mjs";
import { runGit } from "./runGit.mjs";
import { mesclar } from "./merge.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

let repo;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.limpar());
const git = (...argumentos) => runGit(argumentos, { cwd: repo.raiz });

async function ramo(nome, arquivo, conteudo) {
  await git("checkout", "-q", "-b", nome, "main");
  await writeFile(path.join(repo.raiz, arquivo), conteudo);
  await git("add", ".");
  await git("commit", "-q", "-m", nome);
  const sha = (await git("rev-parse", "HEAD")).trim();
  await git("checkout", "-q", "main");
  return sha;
}

const dados = (integracao, parte) => ({ raizDoRepo: repo.raiz, integracao, parte, branchDaParte: "parte", branchDaIntegracao: "integracao" });

test("devolve o tree do merge de mudanças que não se tocam", async () => {
  const um = await ramo("um", "um.txt", "1\n");
  const dois = await ramo("dois", "dois.txt", "2\n");
  const arvore = await mesclar(runGit, dados(um, dois));
  assert.match(arvore, /^[0-9a-f]{40}$/);
  const arquivos = (await git("ls-tree", "--name-only", arvore)).split("\n");
  assert.deepEqual(arquivos.filter((a) => a.endsWith(".txt")).sort(), ["a.txt", "dois.txt", "um.txt"]);
});

test("conflito vira MergeConflictError com os arquivos", async () => {
  const x = await ramo("x", "a.txt", "x\n");
  const y = await ramo("y", "a.txt", "y\n");
  await assert.rejects(mesclar(runGit, dados(x, y)), (erro) => {
    assert.ok(erro instanceof MergeConflictError);
    assert.deepEqual(erro.arquivos, ["a.txt"]);
    return true;
  });
});
