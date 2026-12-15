import assert from "node:assert/strict";
import { test } from "node:test";
import { GitError } from "../worktrees/gitError.mjs";
import { clonePublicRepository } from "./clonePublicRepository.mjs";
import { CallError } from "./callError.mjs";

function fakeGit(remote) {
  const calls = [];
  const folders = [];
  const git = async (args, { cwd }) => {
    calls.push(args);
    folders.push(cwd);
    if (args[0] !== "remote") return "";
    if (remote instanceof Error) throw remote;
    return remote;
  };
  return { git, calls, folders };
}

test("public repository: asks the API without a credential and clones from the clean address, without the credential helper and outside the project", async () => {
  const { git, calls, folders } = fakeGit("https://token@github.com/dono/repo.git\n");
  const requests = [];
  await clonePublicRepository({ pasta: "/p", destino: "/trabalho/d", git, buscar: async (url, options) => { requests.push([url, options]); return { status: 200 }; } });
  assert.equal(requests[0][0], "https://api.github.com/repos/dono/repo");
  assert.equal(requests[0][1].headers, undefined);
  assert.deepEqual(calls[1], ["-c", "credential.helper=", "clone", "-q", "--depth", "1", "https://github.com/dono/repo.git", "/trabalho/d"]);
  assert.deepEqual(folders, ["/p", "/trabalho"]);
});

test("anything other than 200 is refused without cloning", async () => {
  for (const buscar of [async () => ({ status: 404 }), async () => ({ status: 403 }), async () => { throw new Error("no network"); }]) {
    const { git, calls } = fakeGit("git@github.com:dono/repo.git");
    await assert.rejects(clonePublicRepository({ pasta: "/p", destino: "/d", git, buscar }), CallError);
    assert.equal(calls.length, 1);
  }
});

test("no origin, or an origin on another server, is refused without calling the API", async () => {
  for (const remote of [new GitError("no origin"), "https://gitlab.com/dono/repo.git"]) {
    const { git } = fakeGit(remote);
    await assert.rejects(clonePublicRepository({ pasta: "/p", destino: "/d", git, buscar: () => assert.fail("should not call the API") }), CallError);
  }
});
