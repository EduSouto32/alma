import assert from "node:assert/strict";
import { test } from "node:test";
import { githubRepository } from "./githubRepository.mjs";

test("reads owner and repository over https and ssh, with or without .git, credential and line break", () => {
  for (const url of [
    "https://github.com/owner/repo.x.git\n", "https://github.com/owner/repo.x", "https://user@github.com/owner/repo.x.git",
    "git@github.com:owner/repo.x.git", "ssh://git@github.com/owner/repo.x.git",
  ]) assert.deepEqual(githubRepository(url), { owner: "owner", repository: "repo.x" }, url);
});

test("another server, an imitation of github.com and an odd path return null", () => {
  for (const url of [
    "https://gitlab.com/owner/repo.git", "https://github.com.mau.com/owner/repo", "https://mau.com/github.com/owner/repo",
    "https://github.com/owner/repo/extra", "https://github.com/owner/..", "C:/repos/x", "",
  ]) assert.equal(githubRepository(url), null, url);
});
