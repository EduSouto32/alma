import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { createWorktree } from "./createWorktree.mjs";
import { runGit } from "./runGit.mjs";
import { listSoulAgentsWorktrees } from "./listSoulAgentsWorktrees.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

test("lists only the worktrees of soul-agents/ branches, without the main one or those of other branches", async () => {
  const repo = await createRepositoryForTest();
  try {
    await createWorktree({ repoRoot: repo.root, tempFolder: repo.tempFolder, execution: "exec-1", part: "part-a" });
    const loose = path.join(path.dirname(repo.root), "repo.worktrees", "outside-soul-agents");
    await runGit(["worktree", "add", "-b", "other/thing", loose], { cwd: repo.root });
    const branches = (await listSoulAgentsWorktrees({ repoRoot: repo.root })).map((w) => w.branch);
    assert.deepEqual(branches, ["soul-agents/exec-1/part-a"]);
  } finally {
    await repo.clean();
  }
});

test("with no soulAgents worktree, returns an empty list", async () => {
  const repo = await createRepositoryForTest();
  try {
    assert.deepEqual(await listSoulAgentsWorktrees({ repoRoot: repo.root }), []);
  } finally {
    await repo.clean();
  }
});
