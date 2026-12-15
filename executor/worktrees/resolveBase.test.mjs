import assert from "node:assert/strict";
import { test } from "node:test";
import { WorktreeError } from "./worktreeError.mjs";
import { runGit } from "./runGit.mjs";
import { resolveBase } from "./resolveBase.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

async function withRepository(body) {
  const repo = await createRepositoryForTest();
  try {
    await body(repo);
  } finally {
    await repo.limpar();
  }
}

test("resolves branch, HEAD, tag and SHA to the commit's SHA", () =>
  withRepository(async (repo) => {
    const git = (...a) => runGit(a, { cwd: repo.raiz });
    const sha = (await git("rev-parse", "HEAD")).trim();
    await git("tag", "-a", "v1", "-m", "annotated");
    for (const base of ["main", "HEAD", "v1", sha, sha.slice(0, 8)]) {
      assert.equal(await resolveBase({ raizDoRepo: repo.raiz, base }), sha, base);
    }
  }));

test("refuses an empty, nonexistent base and one that looks like a git option", () =>
  withRepository(async (repo) => {
    for (const base of ["", "   ", null, undefined, "nao-existe", "--detach", "-f", "--help"]) {
      await assert.rejects(resolveBase({ raizDoRepo: repo.raiz, base }), WorktreeError, String(base));
    }
  }));

test("passes --end-of-options to git and lets through an error that is not from git", async () => {
  let received;
  const fakeGit = async (args) => { received = args; return "abc\n"; };
  assert.equal(await resolveBase({ raizDoRepo: "/r", base: "main", git: fakeGit }), "abc");
  assert.deepEqual(received, ["rev-parse", "--verify", "--end-of-options", "main^{commit}"]);
  const unexpected = new Error("disco");
  await assert.rejects(resolveBase({ raizDoRepo: "/r", base: "main", git: async () => { throw unexpected; } }), (e) => e === unexpected);
});
