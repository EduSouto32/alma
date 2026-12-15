import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { createWorktree } from "./createWorktree.mjs";
import { runGit } from "./runGit.mjs";
import { listSoulAgentsWorktrees } from "./listSoulAgentsWorktrees.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

test("lista só os worktrees de branches soul-agents/, sem o principal nem os de outras branches", async () => {
  const repo = await createRepositoryForTest();
  try {
    await createWorktree({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao: "exec-1", parte: "parte-a" });
    const solto = path.join(path.dirname(repo.raiz), "repo.worktrees", "fora-da-alma");
    await runGit(["worktree", "add", "-b", "outra/coisa", solto], { cwd: repo.raiz });
    const branches = (await listSoulAgentsWorktrees({ raizDoRepo: repo.raiz })).map((w) => w.branch);
    assert.deepEqual(branches, ["soul-agents/exec-1/parte-a"]);
  } finally {
    await repo.limpar();
  }
});

test("sem nenhum worktree da soulAgents, devolve lista vazia", async () => {
  const repo = await createRepositoryForTest();
  try {
    assert.deepEqual(await listSoulAgentsWorktrees({ raizDoRepo: repo.raiz }), []);
  } finally {
    await repo.limpar();
  }
});
