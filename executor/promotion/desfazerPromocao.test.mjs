import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { executarGit } from "../worktrees/executarGit.mjs";
import { criarRepositorioParaTeste } from "../worktrees/repositorioParaTeste.mjs";
import { desfazerPromocao } from "./desfazerPromocao.mjs";

let repo;
before(async () => { repo = await criarRepositorioParaTeste(); });
after(() => repo.limpar());
const git = (...argumentos) => executarGit(argumentos, { cwd: repo.raiz });

test("com o HEAD no lugar, guarda o estado num stash e volta ao HEAD", async () => {
  const head = (await git("rev-parse", "HEAD")).trim();
  await writeFile(path.join(repo.raiz, "novo.txt"), "x\n");
  await git("add", "novo.txt");
  const { desfeito, stash } = await desfazerPromocao({ raizDoRepo: repo.raiz, headConferido: head, mensagemDoStash: "teste" });
  assert.equal(desfeito, true);
  assert.equal((await git("show", `${stash}:novo.txt`)), "x\n");
  assert.equal(await git("status", "--porcelain"), "");
  assert.equal((await git("rev-parse", "HEAD")).trim(), head);
});

test("sem nada a guardar, não cria stash e ainda assim volta ao HEAD", async () => {
  const head = (await git("rev-parse", "HEAD")).trim();
  const { desfeito, stash } = await desfazerPromocao({ raizDoRepo: repo.raiz, headConferido: head, mensagemDoStash: "teste" });
  assert.deepEqual({ desfeito, stash }, { desfeito: true, stash: null });
});

test("se o HEAD mudou, não desfaz nada e avisa", async () => {
  const antes = (await git("rev-parse", "HEAD")).trim();
  await writeFile(path.join(repo.raiz, "b.txt"), "b\n");
  await git("add", "b.txt");
  await git("commit", "-q", "-m", "mudou");
  await writeFile(path.join(repo.raiz, "solto.txt"), "meu\n");
  await git("add", "solto.txt");
  const { desfeito, nota } = await desfazerPromocao({ raizDoRepo: repo.raiz, headConferido: antes, mensagemDoStash: "teste" });
  assert.equal(desfeito, false);
  assert.match(nota, /o HEAD mudou de/);
  assert.match(await git("status", "--porcelain"), /A  solto\.txt/, "o trabalho do dono segue lá");
});
