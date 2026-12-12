import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { criarWorktree } from "./criarWorktree.mjs";
import { executarGit } from "./executarGit.mjs";
import { listarWorktreesDaAlma } from "./listarWorktreesDaAlma.mjs";
import { criarRepositorioParaTeste } from "./repositorioParaTeste.mjs";

test("lista só os worktrees de branches alma/, sem o principal nem os de outras branches", async () => {
  const repo = await criarRepositorioParaTeste();
  try {
    await criarWorktree({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao: "exec-1", parte: "parte-a" });
    const solto = path.join(path.dirname(repo.raiz), "repo.worktrees", "fora-da-alma");
    await executarGit(["worktree", "add", "-b", "outra/coisa", solto], { cwd: repo.raiz });
    const branches = (await listarWorktreesDaAlma({ raizDoRepo: repo.raiz })).map((w) => w.branch);
    assert.deepEqual(branches, ["alma/exec-1/parte-a"]);
  } finally {
    await repo.limpar();
  }
});

test("sem nenhum worktree da alma, devolve lista vazia", async () => {
  const repo = await criarRepositorioParaTeste();
  try {
    assert.deepEqual(await listarWorktreesDaAlma({ raizDoRepo: repo.raiz }), []);
  } finally {
    await repo.limpar();
  }
});
