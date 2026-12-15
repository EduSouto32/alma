import assert from "node:assert/strict";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { openRepository } from "./openRepository.mjs";
import { RepositoryError } from "./repositoryError.mjs";

test("finds the repository root from a subfolder and returns the real temporary folder", async () => {
  const root = await openRepository(path.join(import.meta.dirname, "execution"));
  assert.equal(root.raizDoRepo, await realpath(path.resolve(import.meta.dirname, "..")));
  assert.equal(root.pastaTemporaria, await realpath(tmpdir()));
});

test("refuses with RepositoryError outside a repository", async () => {
  const outside = await mkdtemp(path.join(tmpdir(), "fora-do-repo-"));
  try {
    await assert.rejects(openRepository(outside), (error) => {
      assert.ok(error instanceof RepositoryError);
      assert.match(error.message, /Not a usable git repository here/);
      return true;
    });
  } finally {
    await rm(outside, { recursive: true, force: true });
  }
});
