import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { appendFile, mkdir, rm, symlink, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { createWorktree } from "./createWorktree.mjs";
import { WorktreeError } from "./worktreeError.mjs";
import { runGit } from "./runGit.mjs";
import { removeWorktree } from "./removeWorktree.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

const git = (cwd, ...args) => runGit(args, { cwd });

async function withWorktree(body, { parte = "parte-a" } = {}) {
  const repo = await createRepositoryForTest();
  try {
    const dados = { raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao: "exec-1", parte };
    const { pasta, branch } = await createWorktree(dados);
    await body({ repo, dados, pasta, branch });
  } finally {
    await repo.limpar();
  }
}

const commitFile = async (pasta, file) => {
  await writeFile(path.join(pasta, file), "x\n");
  await git(pasta, "add", ".");
  await git(pasta, "commit", "-m", `work ${file}`);
};
const branchExists = async (repo, branch) => (await git(repo.raiz, "branch", "--list", branch)).trim() !== "";

test("refuses to remove with a modified tracked file", () =>
  withWorktree(async ({ dados, pasta }) => {
    await writeFile(path.join(pasta, "a.txt"), "mudou\n");
    await assert.rejects(removeWorktree({ ...dados, base: "main" }), (e) => e instanceof WorktreeError && /uncommitted changes/.test(e.message));
    assert.equal(existsSync(pasta), true);
  }));

test("refuses to remove with an untracked file, even inside a new folder", () =>
  withWorktree(async ({ dados, pasta }) => {
    await writeFile(path.join(pasta, "novo.txt"), "x\n");
    await assert.rejects(removeWorktree({ ...dados, base: "main" }), /uncommitted changes/);
    assert.equal(existsSync(pasta), true);
  }));

test("refuses to remove with a commit that is not in the base and keeps the branch", () =>
  withWorktree(async ({ repo, dados, pasta, branch }) => {
    await commitFile(pasta, "b.txt");
    await assert.rejects(removeWorktree({ ...dados, base: "main" }), (e) => e instanceof WorktreeError && /1 commit/.test(e.message));
    assert.equal(existsSync(pasta), true);
    assert.equal(await branchExists(repo, branch), true);
  }));

test("an ignored file does not block and is returned in the list of deleted ones", () =>
  withWorktree(async ({ repo, dados, pasta }) => {
    await appendFile(path.join(repo.raiz, ".git", "info", "exclude"), "ignorado.txt\nartefatos/\n");
    await writeFile(path.join(pasta, "ignorado.txt"), "x\n");
    await mkdir(path.join(pasta, "artefatos"));
    await writeFile(path.join(pasta, "artefatos", "y.bin"), "y\n");
    const { ignorados } = await removeWorktree({ ...dados, base: "main" });
    assert.deepEqual([...ignorados].sort(), ["artefatos/y.bin", "ignorado.txt"]);
    assert.equal(existsSync(pasta), false);
  }));

test("without ignored files, returns an empty list", () =>
  withWorktree(async ({ dados }) => {
    assert.deepEqual(await removeWorktree({ ...dados, base: "main" }), { ignorados: [] });
  }));

test("refuses when the base is the branch itself with an exclusive commit: the commit would be left without another reference", () =>
  withWorktree(async ({ repo, dados, pasta, branch }) => {
    await commitFile(pasta, "b.txt");
    await assert.rejects(removeWorktree({ ...dados, base: branch }), (e) => e instanceof WorktreeError && /not in any other reference/.test(e.message));
    assert.equal(existsSync(pasta), true);
    assert.equal(await branchExists(repo, branch), true);
  }));

test("refuses when the base is the SHA of the branch tip, and keeps folder and branch", () =>
  withWorktree(async ({ repo, dados, pasta, branch }) => {
    await commitFile(pasta, "b.txt");
    const sha = (await git(pasta, "rev-parse", "HEAD")).trim();
    await assert.rejects(removeWorktree({ ...dados, base: sha }), (e) => e instanceof WorktreeError && /not in any other reference/.test(e.message));
    assert.equal(existsSync(pasta), true);
    assert.equal(await branchExists(repo, branch), true);
  }));

test("removes when the branch's commit is also on a tag", () =>
  withWorktree(async ({ repo, dados, pasta, branch }) => {
    await commitFile(pasta, "b.txt");
    const sha = (await git(pasta, "rev-parse", "HEAD")).trim();
    await git(repo.raiz, "tag", "-a", "-m", "entrega", "entrega", branch);
    await removeWorktree({ ...dados, base: "entrega" });
    assert.equal(existsSync(pasta), false);
    assert.equal(await branchExists(repo, branch), false);
    assert.equal((await git(repo.raiz, "rev-parse", "entrega^{commit}")).trim(), sha);
  }));

test("creating and removing with the repo root passed through a link (junction) does not stall the cycle", async () => {
  const repo = await createRepositoryForTest();
  const link = path.join(tmpdir(), `soul-agents-link-${process.pid}-${Date.now()}`);
  try {
    await symlink(path.dirname(repo.raiz), link, "junction");
    const dados = { raizDoRepo: path.join(link, "repo"), pastaTemporaria: repo.pastaTemporaria, execucao: "exec-1", parte: "parte-a" };
    const { pasta } = await createWorktree(dados);
    assert.equal(existsSync(pasta), true);
    await removeWorktree({ ...dados, base: "main" });
    assert.equal(existsSync(pasta), false);
  } finally {
    await rm(link, { force: true }).catch(() => unlink(link));
    await repo.limpar();
  }
});

test("removes the clean worktree, deletes the branch and the execution's empty folder", () =>
  withWorktree(async ({ repo, dados, pasta, branch }) => {
    await removeWorktree({ ...dados, base: "main" });
    assert.equal(existsSync(pasta), false);
    assert.equal(existsSync(path.dirname(pasta)), false);
    assert.equal(await branchExists(repo, branch), false);
  }));

test("removes when the commit has already been merged into the base", () =>
  withWorktree(async ({ repo, dados, pasta, branch }) => {
    await commitFile(pasta, "b.txt");
    await git(repo.raiz, "merge", "--ff-only", branch);
    await removeWorktree({ ...dados, base: "main" });
    assert.equal(existsSync(pasta), false);
    assert.equal(await branchExists(repo, branch), false);
  }));

test("removes even with the main repository on another unrelated branch (does not depend on its HEAD)", () =>
  withWorktree(async ({ repo, dados, pasta, branch }) => {
    await git(repo.raiz, "checkout", "--orphan", "sem-relacao");
    await git(repo.raiz, "commit", "--allow-empty", "-m", "other history");
    await removeWorktree({ ...dados, base: "main" });
    assert.equal(existsSync(pasta), false);
    assert.equal(await branchExists(repo, branch), false);
  }));

test("keeps the execution's folder while another part is still in it", () =>
  withWorktree(async ({ dados }) => {
    const { pasta: other } = await createWorktree({ ...dados, parte: "parte-b" });
    await removeWorktree({ ...dados, base: "main" });
    assert.equal(existsSync(other), true);
  }));

test("refuses a missing base, a base that looks like an option, and a worktree that does not exist", () =>
  withWorktree(async ({ dados, pasta }) => {
    await assert.rejects(removeWorktree(dados), /provide the base/);
    await assert.rejects(removeWorktree({ ...dados, base: "--detach" }), (e) => e instanceof WorktreeError && /base/.test(e.message));
    assert.equal(existsSync(pasta), true);
    await assert.rejects(removeWorktree({ ...dados, parte: "outra", base: "main" }), /there is no worktree/);
  }));

test("refuses when the branch is in a worktree that is not the contract's folder", async () => {
  const repo = await createRepositoryForTest();
  try {
    const other = path.join(path.dirname(repo.raiz), "em-outro-lugar");
    await git(repo.raiz, "worktree", "add", "-b", "soul-agents/exec-1/parte-a", other);
    const dados = { raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao: "exec-1", parte: "parte-a" };
    await assert.rejects(removeWorktree({ ...dados, base: "main" }), (e) => e instanceof WorktreeError && /em-outro-lugar/.test(e.message));
    assert.equal(existsSync(other), true);
  } finally {
    await repo.limpar();
  }
});

test("with attempt 2, removes only its worktree and branch; the one from attempt 1 stays", () =>
  withWorktree(async ({ repo, dados, pasta, branch }) => {
    const second = await createWorktree({ ...dados, tentativa: 2 });
    await removeWorktree({ ...dados, tentativa: 2, base: "main" });
    assert.equal(existsSync(second.pasta), false);
    assert.equal(await branchExists(repo, second.branch), false);
    assert.equal(existsSync(pasta), true);
    assert.equal(await branchExists(repo, branch), true);
  }));

test("without informing the attempt, does not touch the worktree of attempt 2", () =>
  withWorktree(async ({ dados }) => {
    const second = await createWorktree({ ...dados, tentativa: 2 });
    await removeWorktree({ ...dados, base: "main" });
    assert.equal(existsSync(second.pasta), true);
  }));
