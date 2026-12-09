import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { ehWorktree } from "./worktree.mjs";

const raiz = mkdtempSync(join(tmpdir(), "alma-worktree-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

function pasta(nome) {
  const caminho = join(raiz, nome);
  mkdirSync(caminho);
  return caminho;
}

test("a pasta principal do repositório, com .git de verdade, não é worktree", () => {
  const principal = pasta("principal");
  mkdirSync(join(principal, ".git"));
  assert.equal(ehWorktree(principal), false);
});

test("um worktree, com .git em arquivo, é reconhecido", () => {
  const worktree = pasta("worktree");
  writeFileSync(join(worktree, ".git"), "gitdir: C:/alma/.git/worktrees/x\n");
  assert.equal(ehWorktree(worktree), true);
});

test("uma pasta sem .git (alma baixada em zip) não é worktree", () => {
  assert.equal(ehWorktree(pasta("zip")), false);
});
