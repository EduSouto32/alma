import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { appendFile, mkdir, rm, symlink, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { criarWorktree } from "./criarWorktree.mjs";
import { ErroDeWorktree } from "./erroDeWorktree.mjs";
import { executarGit } from "./executarGit.mjs";
import { removerWorktree } from "./removerWorktree.mjs";
import { criarRepositorioParaTeste } from "./repositorioParaTeste.mjs";

const git = (cwd, ...argumentos) => executarGit(argumentos, { cwd });

async function comWorktree(corpo, { parte = "parte-a" } = {}) {
  const repo = await criarRepositorioParaTeste();
  try {
    const dados = { raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao: "exec-1", parte };
    const { pasta, branch } = await criarWorktree(dados);
    await corpo({ repo, dados, pasta, branch });
  } finally {
    await repo.limpar();
  }
}

const commitar = async (pasta, arquivo) => {
  await writeFile(path.join(pasta, arquivo), "x\n");
  await git(pasta, "add", ".");
  await git(pasta, "commit", "-m", `trabalho ${arquivo}`);
};
const existeBranch = async (repo, branch) => (await git(repo.raiz, "branch", "--list", branch)).trim() !== "";

test("recusa remover com arquivo rastreado modificado", () =>
  comWorktree(async ({ dados, pasta }) => {
    await writeFile(path.join(pasta, "a.txt"), "mudou\n");
    await assert.rejects(removerWorktree({ ...dados, base: "main" }), (e) => e instanceof ErroDeWorktree && /não commitada/.test(e.message));
    assert.equal(existsSync(pasta), true);
  }));

test("recusa remover com arquivo não rastreado, inclusive dentro de pasta nova", () =>
  comWorktree(async ({ dados, pasta }) => {
    await writeFile(path.join(pasta, "novo.txt"), "x\n");
    await assert.rejects(removerWorktree({ ...dados, base: "main" }), /não commitada/);
    assert.equal(existsSync(pasta), true);
  }));

test("recusa remover com commit que não está na base e preserva a branch", () =>
  comWorktree(async ({ repo, dados, pasta, branch }) => {
    await commitar(pasta, "b.txt");
    await assert.rejects(removerWorktree({ ...dados, base: "main" }), (e) => e instanceof ErroDeWorktree && /1 commit/.test(e.message));
    assert.equal(existsSync(pasta), true);
    assert.equal(await existeBranch(repo, branch), true);
  }));

test("arquivo ignorado não bloqueia e é devolvido na lista dos apagados", () =>
  comWorktree(async ({ repo, dados, pasta }) => {
    await appendFile(path.join(repo.raiz, ".git", "info", "exclude"), "ignorado.txt\nartefatos/\n");
    await writeFile(path.join(pasta, "ignorado.txt"), "x\n");
    await mkdir(path.join(pasta, "artefatos"));
    await writeFile(path.join(pasta, "artefatos", "y.bin"), "y\n");
    const { ignorados } = await removerWorktree({ ...dados, base: "main" });
    assert.deepEqual([...ignorados].sort(), ["artefatos/y.bin", "ignorado.txt"]);
    assert.equal(existsSync(pasta), false);
  }));

test("sem arquivos ignorados, devolve lista vazia", () =>
  comWorktree(async ({ dados }) => {
    assert.deepEqual(await removerWorktree({ ...dados, base: "main" }), { ignorados: [] });
  }));

test("recusa quando a base é a própria branch com commit exclusivo: o commit ficaria sem outra referência", () =>
  comWorktree(async ({ repo, dados, pasta, branch }) => {
    await commitar(pasta, "b.txt");
    await assert.rejects(removerWorktree({ ...dados, base: branch }), (e) => e instanceof ErroDeWorktree && /nenhuma outra referência/.test(e.message));
    assert.equal(existsSync(pasta), true);
    assert.equal(await existeBranch(repo, branch), true);
  }));

test("recusa quando a base é o SHA da ponta da branch, e preserva pasta e branch", () =>
  comWorktree(async ({ repo, dados, pasta, branch }) => {
    await commitar(pasta, "b.txt");
    const sha = (await git(pasta, "rev-parse", "HEAD")).trim();
    await assert.rejects(removerWorktree({ ...dados, base: sha }), (e) => e instanceof ErroDeWorktree && /nenhuma outra referência/.test(e.message));
    assert.equal(existsSync(pasta), true);
    assert.equal(await existeBranch(repo, branch), true);
  }));

test("remove quando o commit da branch também está numa tag", () =>
  comWorktree(async ({ repo, dados, pasta, branch }) => {
    await commitar(pasta, "b.txt");
    const sha = (await git(pasta, "rev-parse", "HEAD")).trim();
    await git(repo.raiz, "tag", "-a", "-m", "entrega", "entrega", branch);
    await removerWorktree({ ...dados, base: "entrega" });
    assert.equal(existsSync(pasta), false);
    assert.equal(await existeBranch(repo, branch), false);
    assert.equal((await git(repo.raiz, "rev-parse", "entrega^{commit}")).trim(), sha);
  }));

test("criar e remover com a raiz do repo passada por um link (junction) não trava o ciclo", async () => {
  const repo = await criarRepositorioParaTeste();
  const link = path.join(tmpdir(), `alma-link-${process.pid}-${Date.now()}`);
  try {
    await symlink(path.dirname(repo.raiz), link, "junction");
    const dados = { raizDoRepo: path.join(link, "repo"), pastaTemporaria: repo.pastaTemporaria, execucao: "exec-1", parte: "parte-a" };
    const { pasta } = await criarWorktree(dados);
    assert.equal(existsSync(pasta), true);
    await removerWorktree({ ...dados, base: "main" });
    assert.equal(existsSync(pasta), false);
  } finally {
    await rm(link, { force: true }).catch(() => unlink(link));
    await repo.limpar();
  }
});

test("remove o worktree limpo, apaga a branch e a pasta vazia da execução", () =>
  comWorktree(async ({ repo, dados, pasta, branch }) => {
    await removerWorktree({ ...dados, base: "main" });
    assert.equal(existsSync(pasta), false);
    assert.equal(existsSync(path.dirname(pasta)), false);
    assert.equal(await existeBranch(repo, branch), false);
  }));

test("remove quando o commit já foi fundido na base", () =>
  comWorktree(async ({ repo, dados, pasta, branch }) => {
    await commitar(pasta, "b.txt");
    await git(repo.raiz, "merge", "--ff-only", branch);
    await removerWorktree({ ...dados, base: "main" });
    assert.equal(existsSync(pasta), false);
    assert.equal(await existeBranch(repo, branch), false);
  }));

test("remove mesmo com o repositório principal em outra branch sem relação (não depende do HEAD dele)", () =>
  comWorktree(async ({ repo, dados, pasta, branch }) => {
    await git(repo.raiz, "checkout", "--orphan", "sem-relacao");
    await git(repo.raiz, "commit", "--allow-empty", "-m", "outra historia");
    await removerWorktree({ ...dados, base: "main" });
    assert.equal(existsSync(pasta), false);
    assert.equal(await existeBranch(repo, branch), false);
  }));

test("mantém a pasta da execução quando ainda há outra parte nela", () =>
  comWorktree(async ({ dados }) => {
    const { pasta: outra } = await criarWorktree({ ...dados, parte: "parte-b" });
    await removerWorktree({ ...dados, base: "main" });
    assert.equal(existsSync(outra), true);
  }));

test("recusa base ausente, base que parece opção e worktree que não existe", () =>
  comWorktree(async ({ dados, pasta }) => {
    await assert.rejects(removerWorktree(dados), /informe a base/);
    await assert.rejects(removerWorktree({ ...dados, base: "--detach" }), (e) => e instanceof ErroDeWorktree && /base/.test(e.message));
    assert.equal(existsSync(pasta), true);
    await assert.rejects(removerWorktree({ ...dados, parte: "outra", base: "main" }), /não há worktree/);
  }));

test("recusa quando a branch está num worktree que não é o da pasta do contrato", async () => {
  const repo = await criarRepositorioParaTeste();
  try {
    const outro = path.join(path.dirname(repo.raiz), "em-outro-lugar");
    await git(repo.raiz, "worktree", "add", "-b", "alma/exec-1/parte-a", outro);
    const dados = { raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao: "exec-1", parte: "parte-a" };
    await assert.rejects(removerWorktree({ ...dados, base: "main" }), (e) => e instanceof ErroDeWorktree && /em-outro-lugar/.test(e.message));
    assert.equal(existsSync(outro), true);
  } finally {
    await repo.limpar();
  }
});

test("com tentativa 2, remove só o worktree e a branch dela; o da tentativa 1 fica", () =>
  comWorktree(async ({ repo, dados, pasta, branch }) => {
    const segunda = await criarWorktree({ ...dados, tentativa: 2 });
    await removerWorktree({ ...dados, tentativa: 2, base: "main" });
    assert.equal(existsSync(segunda.pasta), false);
    assert.equal(await existeBranch(repo, segunda.branch), false);
    assert.equal(existsSync(pasta), true);
    assert.equal(await existeBranch(repo, branch), true);
  }));

test("sem informar a tentativa, não mexe no worktree da tentativa 2", () =>
  comWorktree(async ({ dados }) => {
    const segunda = await criarWorktree({ ...dados, tentativa: 2 });
    await removerWorktree({ ...dados, base: "main" });
    assert.equal(existsSync(segunda.pasta), true);
  }));
