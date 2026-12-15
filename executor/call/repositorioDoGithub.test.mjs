import assert from "node:assert/strict";
import { test } from "node:test";
import { repositorioDoGithub } from "./repositorioDoGithub.mjs";

test("lê dono e repositório em https e ssh, com ou sem .git, credencial e quebra de linha", () => {
  for (const url of [
    "https://github.com/dono/repo.x.git\n", "https://github.com/dono/repo.x", "https://usuario@github.com/dono/repo.x.git",
    "git@github.com:dono/repo.x.git", "ssh://git@github.com/dono/repo.x.git",
  ]) assert.deepEqual(repositorioDoGithub(url), { dono: "dono", repositorio: "repo.x" }, url);
});

test("outro servidor, imitação do github.com e caminho estranho devolvem null", () => {
  for (const url of [
    "https://gitlab.com/dono/repo.git", "https://github.com.mau.com/dono/repo", "https://mau.com/github.com/dono/repo",
    "https://github.com/dono/repo/extra", "https://github.com/dono/..", "C:/repos/x", "",
  ]) assert.equal(repositorioDoGithub(url), null, url);
});
