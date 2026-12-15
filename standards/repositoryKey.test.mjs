import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { commonPathKey, repositoryKey, mainRepositoryOf } from "./repositoryKey.mjs";
import { pathSlug } from "./pathSlug.mjs";

const root = realpathSync.native(mkdtempSync(join(tmpdir(), "soul-agents-chave-")));
after(() => rmSync(root, { recursive: true, force: true }));
const git = (folder, ...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "protocol.file.allow=always", ...args], { cwd: folder, stdio: "ignore" });

function repository(name) {
  const folder = join(root, name);
  mkdirSync(folder);
  git(folder, "init", "-q");
  git(folder, "commit", "-q", "--allow-empty", "-m", "x");
  return folder;
}

test("the key is the name of the repository folder, and a worktree gets the main repository's", () => {
  const main = repository("meu-repo");
  const worktree = join(root, "outro-nome");
  git(main, "worktree", "add", "-q", worktree, "-b", "ramo");
  assert.equal(repositoryKey(main), "meu-repo");
  assert.equal(repositoryKey(worktree), "meu-repo");
});

test("a folder that is not git or does not exist: null", () => {
  const loose = join(root, "solta");
  mkdirSync(loose);
  assert.equal(repositoryKey(loose), null);
  assert.equal(repositoryKey(join(root, "nao-existe")), null);
});

test("a bare repository uses the name without .git", () => {
  const bare = join(root, "servidor.git");
  mkdirSync(bare);
  git(bare, "init", "-q", "--bare");
  assert.equal(repositoryKey(bare), "servidor");
});

test("a submodule has no key", () => {
  const main = repository("super");
  const child = repository("filho");
  git(main, "submodule", "add", "-q", child, "sub");
  assert.equal(repositoryKey(join(main, "sub")), null);
});

test("missing git rises as an error, not as silence", () => {
  assert.throws(() => repositoryKey(root, "git-que-nao-existe-soul-agents"), /git not found/);
});

test("paths that give no key: empty, dot, drive root, submodule; bare and common give a name", () => {
  for (const bad of ["", "  ", ".", "C:/.git", "C:/", "/.git", "/x/.git/modules/sub", "C:\\x\\.git\\modules\\sub"]) {
    assert.equal(commonPathKey(bad), null, JSON.stringify(bad));
  }
  assert.equal(commonPathKey("C:\\projetos\\produto\\.git\n"), "produto");
  assert.equal(commonPathKey("/srv/produto.git"), "produto");
});

test("the main repository of a worktree carries the main's path", () => {
  const main = repository("principal-com-caminho");
  const worktree = join(root, "wt-com-caminho");
  git(main, "worktree", "add", "-q", worktree, "-b", "ramo2");
  const found = mainRepositoryOf(worktree);
  assert.equal(found.chave, "principal-com-caminho");
  assert.equal(pathSlug(found.caminho), pathSlug(main));
  assert.equal(mainRepositoryOf(join(root, "nao-existe-2")), null);
});
