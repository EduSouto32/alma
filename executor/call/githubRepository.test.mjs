import assert from "node:assert/strict";
import { test } from "node:test";
import { githubRepository } from "./githubRepository.mjs";

test("reads owner and repository over https and ssh, with or without .git, credential and line break", () => {
  for (const url of [
    "https://github.com/dono/repo.x.git\n", "https://github.com/dono/repo.x", "https://usuario@github.com/dono/repo.x.git",
    "git@github.com:dono/repo.x.git", "ssh://git@github.com/dono/repo.x.git",
  ]) assert.deepEqual(githubRepository(url), { dono: "dono", repositorio: "repo.x" }, url);
});

test("another server, an imitation of github.com and an odd path return null", () => {
  for (const url of [
    "https://gitlab.com/dono/repo.git", "https://github.com.mau.com/dono/repo", "https://mau.com/github.com/dono/repo",
    "https://github.com/dono/repo/extra", "https://github.com/dono/..", "C:/repos/x", "",
  ]) assert.equal(githubRepository(url), null, url);
});
