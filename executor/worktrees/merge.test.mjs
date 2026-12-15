import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { MergeConflictError } from "./mergeConflictError.mjs";
import { runGit } from "./runGit.mjs";
import { merge } from "./merge.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

let repo;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.clean());
const git = (...args) => runGit(args, { cwd: repo.root });

async function makeBranch(name, file, content) {
  await git("checkout", "-q", "-b", name, "main");
  await writeFile(path.join(repo.root, file), content);
  await git("add", ".");
  await git("commit", "-q", "-m", name);
  const sha = (await git("rev-parse", "HEAD")).trim();
  await git("checkout", "-q", "main");
  return sha;
}

const data = (integration, part) => ({ repoRoot: repo.root, integration, part, partBranch: "part", integrationBranch: "integration" });

test("returns the merge's tree for changes that do not touch each other", async () => {
  const one = await makeBranch("um", "um.txt", "1\n");
  const two = await makeBranch("two", "two.txt", "2\n");
  const tree = await merge(runGit, data(one, two));
  assert.match(tree, /^[0-9a-f]{40}$/);
  const files = (await git("ls-tree", "--name-only", tree)).split("\n");
  assert.deepEqual(files.filter((a) => a.endsWith(".txt")).sort(), ["a.txt", "two.txt", "um.txt"]);
});

test("a conflict becomes MergeConflictError with the files", async () => {
  const x = await makeBranch("x", "a.txt", "x\n");
  const y = await makeBranch("y", "a.txt", "y\n");
  await assert.rejects(merge(runGit, data(x, y)), (error) => {
    assert.ok(error instanceof MergeConflictError);
    assert.deepEqual(error.files, ["a.txt"]);
    return true;
  });
});
