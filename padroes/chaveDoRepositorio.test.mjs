import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { chaveDoCaminhoComum, chaveDoRepositorio, repositorioPrincipalDe } from "./chaveDoRepositorio.mjs";
import { slugDoCaminho } from "./slugDoCaminho.mjs";

const raiz = realpathSync.native(mkdtempSync(join(tmpdir(), "alma-chave-")));
after(() => rmSync(raiz, { recursive: true, force: true }));
const git = (pasta, ...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "protocol.file.allow=always", ...args], { cwd: pasta, stdio: "ignore" });

function repositorio(nome) {
  const pasta = join(raiz, nome);
  mkdirSync(pasta);
  git(pasta, "init", "-q");
  git(pasta, "commit", "-q", "--allow-empty", "-m", "x");
  return pasta;
}

test("a chave é o nome da pasta do repositório, e um worktree dá a do principal", () => {
  const principal = repositorio("meu-repo");
  const worktree = join(raiz, "outro-nome");
  git(principal, "worktree", "add", "-q", worktree, "-b", "ramo");
  assert.equal(chaveDoRepositorio(principal), "meu-repo");
  assert.equal(chaveDoRepositorio(worktree), "meu-repo");
});

test("pasta que não é git ou que não existe: null", () => {
  const solta = join(raiz, "solta");
  mkdirSync(solta);
  assert.equal(chaveDoRepositorio(solta), null);
  assert.equal(chaveDoRepositorio(join(raiz, "nao-existe")), null);
});

test("repositório bare usa o nome sem .git", () => {
  const bare = join(raiz, "servidor.git");
  mkdirSync(bare);
  git(bare, "init", "-q", "--bare");
  assert.equal(chaveDoRepositorio(bare), "servidor");
});

test("submódulo não tem chave", () => {
  const principal = repositorio("super");
  const filho = repositorio("filho");
  git(principal, "submodule", "add", "-q", filho, "sub");
  assert.equal(chaveDoRepositorio(join(principal, "sub")), null);
});

test("git ausente sobe como erro, não como silêncio", () => {
  assert.throws(() => chaveDoRepositorio(raiz, "git-que-nao-existe-alma"), /git não encontrado/);
});

test("caminhos que não dão chave: vazio, ponto, raiz de drive, submódulo; bare e comum dão nome", () => {
  for (const ruim of ["", "  ", ".", "C:/.git", "C:/", "/.git", "/x/.git/modules/sub", "C:\\x\\.git\\modules\\sub"]) {
    assert.equal(chaveDoCaminhoComum(ruim), null, JSON.stringify(ruim));
  }
  assert.equal(chaveDoCaminhoComum("C:\\projetos\\produto\\.git\n"), "produto");
  assert.equal(chaveDoCaminhoComum("/srv/produto.git"), "produto");
});

test("o repositório principal de um worktree traz o caminho do principal", () => {
  const principal = repositorio("principal-com-caminho");
  const worktree = join(raiz, "wt-com-caminho");
  git(principal, "worktree", "add", "-q", worktree, "-b", "ramo2");
  const achado = repositorioPrincipalDe(worktree);
  assert.equal(achado.chave, "principal-com-caminho");
  assert.equal(slugDoCaminho(achado.caminho), slugDoCaminho(principal));
  assert.equal(repositorioPrincipalDe(join(raiz, "nao-existe-2")), null);
});
