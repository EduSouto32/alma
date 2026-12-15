import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";
import { readPartDiff } from "./readPartDiff.mjs";

let repo;
after(() => repo?.limpar());

test("o diff não executa textconv nem ext-diff configurados no repositório e é gravado no arquivo", async () => {
  repo = await createRepositoryForTest();
  const git = (...args) => runGit(args, { cwd: repo.raiz });
  await writeFile(path.join(repo.raiz, "falha.mjs"), "process.exit(1);\n");
  await writeFile(path.join(repo.raiz, ".gitattributes"), "*.dat diff=ruim\n");
  await git("config", "diff.ruim.textconv", "node falha.mjs");
  await writeFile(path.join(repo.raiz, "x.dat"), "um\n");
  await git("add", ".");
  await git("commit", "-m", "um");
  const de = (await git("rev-parse", "HEAD")).trim();
  await writeFile(path.join(repo.raiz, "x.dat"), "dois\n");
  await git("commit", "-am", "dois");
  const ate = (await git("rev-parse", "HEAD")).trim();
  const arquivo = path.join(path.dirname(repo.raiz), "diff.txt");
  const diff = await readPartDiff({ pasta: repo.raiz, de, ate, arquivo });
  assert.match(diff, /\+dois/);
  assert.equal(await readFile(arquivo, "utf8"), diff);
});
