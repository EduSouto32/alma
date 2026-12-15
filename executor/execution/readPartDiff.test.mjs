import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";
import { readPartDiff } from "./readPartDiff.mjs";

let repo;
after(() => repo?.clean());

test("the diff does not run the textconv or ext-diff configured in the repository, and is written to the file", async () => {
  repo = await createRepositoryForTest();
  const git = (...args) => runGit(args, { cwd: repo.root });
  await writeFile(path.join(repo.root, "failure.mjs"), "process.exit(1);\n");
  await writeFile(path.join(repo.root, ".gitattributes"), "*.dat diff=bad\n");
  await git("config", "diff.bad.textconv", "node failure.mjs");
  await writeFile(path.join(repo.root, "x.dat"), "um\n");
  await git("add", ".");
  await git("commit", "-m", "um");
  const from = (await git("rev-parse", "HEAD")).trim();
  await writeFile(path.join(repo.root, "x.dat"), "two\n");
  await git("commit", "-am", "two");
  const until = (await git("rev-parse", "HEAD")).trim();
  const file = path.join(path.dirname(repo.root), "diff.txt");
  const diff = await readPartDiff({ folder: repo.root, from, until, file });
  assert.match(diff, /\+two/);
  assert.equal(await readFile(file, "utf8"), diff);
});
