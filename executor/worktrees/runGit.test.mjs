import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { GitError } from "./gitError.mjs";
import { runGit } from "./runGit.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

const VARIABLES = ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_OBJECT_DIRECTORY", "GIT_PREFIX", "GIT_ALTERNATE_OBJECT_DIRECTORIES"];

async function withRepository(body) {
  const repo = await createRepositoryForTest();
  try {
    await body(repo);
  } finally {
    await repo.limpar();
  }
}

test("returns the standard output and, on error, rises with the command, the folder and the stderr", () =>
  withRepository(async (repo) => {
    assert.equal((await runGit(["rev-parse", "--abbrev-ref", "HEAD"], { cwd: repo.raiz })).trim(), "main");
    await assert.rejects(
      runGit(["rev-parse", "--verify", "refs/heads/nao-existe"], { cwd: repo.raiz }),
      (error) => error instanceof GitError && error.message.includes("git rev-parse --verify refs/heads/nao-existe") && error.message.includes(repo.raiz) && /fatal|Needed a single revision/i.test(error.message),
    );
  }));

test("an argument with shell metacharacters runs nothing: no file is created", () =>
  withRepository(async (repo) => {
    const mark = "marca-do-shell";
    for (const arg of [`x; mkdir ${mark}`, `x && mkdir ${mark}`, `x > ${mark}`, `$(mkdir ${mark})`]) {
      await assert.rejects(runGit(["rev-parse", "--verify", arg], { cwd: repo.raiz }), GitError);
    }
    assert.equal(existsSync(path.join(repo.raiz, mark)), false);
    assert.equal(existsSync(path.join(process.cwd(), mark)), false);
  }));

test("ignores the GIT_* variables that redirect git, inherited from the environment", () =>
  withRepository(async (repo) => {
    const previous = { ...process.env };
    for (const name of VARIABLES) process.env[name] = path.join(repo.raiz, "nao-existe");
    try {
      assert.equal((await runGit(["rev-parse", "--abbrev-ref", "HEAD"], { cwd: repo.raiz })).trim(), "main");
    } finally {
      for (const name of VARIABLES) {
        if (previous[name] === undefined) delete process.env[name];
        else process.env[name] = previous[name];
      }
    }
  }));

test("exceeds the deadline and rises as GitError", () =>
  withRepository(async (repo) => {
    await assert.rejects(
      runGit(["cat-file", "--batch"], { cwd: repo.raiz, prazoEmMs: 200 }),
      (error) => error instanceof GitError && error.cause?.killed === true,
    );
  }));
