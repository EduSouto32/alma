import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { createIntegrationBranch } from "./createIntegrationBranch.mjs";
import { createWorktree } from "./createWorktree.mjs";
import { BranchOutsideRecordError } from "./branchOutsideRecordError.mjs";
import { MergeConflictError } from "./mergeConflictError.mjs";
import { WorktreeError } from "./worktreeError.mjs";
import { GitError } from "./gitError.mjs";
import { worktreeLocation } from "./worktreeLocation.mjs";
import { runGit } from "./runGit.mjs";
import { mergePartIntoIntegration } from "./mergePartIntoIntegration.mjs";
import { SOUL_AGENTS_IDENTITY } from "./soulAgentsIdentity.mjs";
import { recordPartWork } from "./recordPartWork.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

let repo;
let n = 0;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.limpar());
const git = (...argumentos) => runGit(argumentos, { cwd: repo.raiz });

async function novaExecucao() {
  const execucao = `exec-${++n}`;
  const { branch } = await createIntegrationBranch({ raizDoRepo: repo.raiz, execucao });
  return { execucao, integracao: branch };
}

async function parteComArquivo(execucao, parte, arquivo, conteudo) {
  const { pasta, branch } = await createWorktree({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao, parte });
  await writeFile(path.join(pasta, arquivo), conteudo);
  const base = (await git("rev-parse", "main")).trim();
  await recordPartWork({ pasta, base, arquivos: [arquivo], mensagem: parte });
  return branch;
}

const juntar = (integracao, parte) => mergePartIntoIntegration({ raizDoRepo: repo.raiz, branchDaIntegracao: integracao, branchDaParte: parte, mensagem: `junta ${parte}` });

test("junta a parte na integração com dois pais, sem mexer em HEAD nem na base", async () => {
  const { execucao, integracao } = await novaExecucao();
  const base = (await git("rev-parse", integracao)).trim();
  const parte = await parteComArquivo(execucao, "parte-a", "b.txt", "b\n");
  const resultado = await juntar(integracao, parte);
  assert.equal(resultado.juntou, true);
  assert.equal((await git("rev-parse", integracao)).trim(), resultado.sha);
  assert.equal((await git("rev-list", "--parents", "-n", "1", resultado.sha)).trim().split(" ").length, 3);
  assert.equal((await git("show", `${integracao}:b.txt`)), "b\n");
  assert.equal((await git("rev-parse", "main")).trim(), base);
});

test("branch da parte sem commit novo: nada a juntar", async () => {
  const { execucao, integracao } = await novaExecucao();
  const { branch } = await createWorktree({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao, parte: "parte-a" });
  const antes = (await git("rev-parse", integracao)).trim();
  assert.deepEqual(await juntar(integracao, branch), { juntou: false });
  assert.equal((await git("rev-parse", integracao)).trim(), antes);
});

test("juntar de novo a mesma parte não faz nada", async () => {
  const { execucao, integracao } = await novaExecucao();
  const parte = await parteComArquivo(execucao, "parte-a", "b.txt", "b\n");
  await juntar(integracao, parte);
  assert.deepEqual(await juntar(integracao, parte), { juntou: false });
});

test("conflito: erro tipado com os arquivos e a integração fica como estava", async () => {
  const { execucao, integracao } = await novaExecucao();
  const a = await parteComArquivo(execucao, "parte-a", "a.txt", "versao a\n");
  const b = await parteComArquivo(execucao, "parte-b", "a.txt", "versao b\n");
  await juntar(integracao, a);
  const antes = (await git("rev-parse", integracao)).trim();
  await assert.rejects(juntar(integracao, b), (e) => e instanceof MergeConflictError && e.arquivos.join() === "a.txt");
  assert.equal((await git("rev-parse", integracao)).trim(), antes);
});

test("duas junções concorrentes: as duas entram", async () => {
  const { execucao, integracao } = await novaExecucao();
  const a = await parteComArquivo(execucao, "parte-a", "b.txt", "b\n");
  const b = await parteComArquivo(execucao, "parte-b", "c.txt", "c\n");
  const [ra, rb] = await Promise.all([juntar(integracao, a), juntar(integracao, b)]);
  assert.equal(ra.juntou && rb.juntou, true);
  assert.equal(await git("show", `${integracao}:b.txt`), "b\n");
  assert.equal(await git("show", `${integracao}:c.txt`), "c\n");
});

test("se a integração anda no meio, relê e tenta de novo", async () => {
  const { execucao, integracao } = await novaExecucao();
  const a = await parteComArquivo(execucao, "parte-a", "b.txt", "b\n");
  const b = await parteComArquivo(execucao, "parte-b", "c.txt", "c\n");
  let primeira = true;
  const gitQueAvanca = async (argumentos, opcoes) => {
    if (primeira && argumentos[0] === "update-ref") {
      primeira = false;
      await juntar(integracao, a); // outra parte junta antes do update-ref desta
    }
    return runGit(argumentos, opcoes);
  };
  const r = await mergePartIntoIntegration({ raizDoRepo: repo.raiz, branchDaIntegracao: integracao, branchDaParte: b, mensagem: "junta b", git: gitQueAvanca });
  assert.equal(r.juntou, true);
  assert.equal(await git("show", `${integracao}:b.txt`), "b\n");
  assert.equal(await git("show", `${integracao}:c.txt`), "c\n");
});

async function commitVazioSobre(integracao) {
  const atual = (await git("rev-parse", integracao)).trim();
  return (await git(...SOUL_AGENTS_IDENTITY, "commit-tree", `${atual}^{tree}`, "-p", atual, "-m", "outro")).trim();
}

test("desiste com erro depois do limite de tentativas quando a integração não para de andar", async () => {
  const { execucao, integracao } = await novaExecucao();
  const a = await parteComArquivo(execucao, "parte-a", "b.txt", "b\n");
  const disputa = async (argumentos, opcoes) => {
    if (argumentos[0] === "update-ref") await git("update-ref", `refs/heads/${integracao}`, await commitVazioSobre(integracao));
    return runGit(argumentos, opcoes);
  };
  await assert.rejects(
    mergePartIntoIntegration({ raizDoRepo: repo.raiz, branchDaIntegracao: integracao, branchDaParte: a, mensagem: "m", limiteDeTentativas: 3, git: disputa, esperar: async () => {} }),
    (e) => e instanceof GitError && /3 tentativas/.test(e.message),
  );
});

test("falha do update-ref que não é disputa sobe na hora, sem repetir", async () => {
  const { execucao, integracao } = await novaExecucao();
  const a = await parteComArquivo(execucao, "parte-a", "b.txt", "b\n");
  const original = new GitError("disco cheio");
  let chamadas = 0;
  const falha = (argumentos, opcoes) => {
    if (argumentos[0] !== "update-ref") return runGit(argumentos, opcoes);
    chamadas += 1;
    return Promise.reject(original);
  };
  await assert.rejects(mergePartIntoIntegration({ raizDoRepo: repo.raiz, branchDaIntegracao: integracao, branchDaParte: a, mensagem: "m", git: falha }), (e) => e === original);
  assert.equal(chamadas, 1);
});

test("nove junções concorrentes: todas entram", async () => {
  const { execucao, integracao } = await novaExecucao();
  const partes = [];
  for (let i = 1; i <= 9; i++) partes.push(await parteComArquivo(execucao, `parte-${i}`, `f${i}.txt`, `${i}\n`));
  const resultados = await Promise.all(partes.map((parte) => juntar(integracao, parte)));
  assert.equal(resultados.every((r) => r.juntou), true);
  for (let i = 1; i <= 9; i++) assert.equal(await git("show", `${integracao}:f${i}.txt`), `${i}\n`);
});

test("integração inexistente: erro tipado", async () => {
  const { execucao } = await novaExecucao();
  const parte = await parteComArquivo(execucao, "parte-a", "b.txt", "b\n");
  await assert.rejects(juntar("soul-agents/nao-existe/_integracao", parte), (e) => e instanceof WorktreeError && /não existe/.test(e.message));
});

test("branch da parte inexistente: erro tipado", async () => {
  const { integracao } = await novaExecucao();
  await assert.rejects(juntar(integracao, "soul-agents/x/parte-z"), (e) => e instanceof WorktreeError && /não existe/.test(e.message));
});

test("com o sha registrado: junta esse commit; se a branch andou depois, recusa com erro tipado e não junta", async () => {
  const { execucao, integracao } = await novaExecucao();
  const parte = await parteComArquivo(execucao, "parte-a", "b.txt", "b\n");
  const registrado = (await git("rev-parse", parte)).trim();
  const antes = (await git("rev-parse", integracao)).trim();
  const worktree = worktreeLocation({ raizDoRepo: repo.raiz, execucao, parte: "parte-a", pastaTemporaria: repo.pastaTemporaria }).pasta;
  await writeFile(path.join(worktree, "intruso.txt"), "i\n");
  await runGit(["add", "."], { cwd: worktree });
  await runGit([...SOUL_AGENTS_IDENTITY, "commit", "-m", "depois do registro"], { cwd: worktree });
  await assert.rejects(
    mergePartIntoIntegration({ raizDoRepo: repo.raiz, branchDaIntegracao: integracao, branchDaParte: parte, shaDaParte: registrado, mensagem: "junta" }),
    (erro) => erro instanceof BranchOutsideRecordError && erro.registrado === registrado,
  );
  assert.equal((await git("rev-parse", integracao)).trim(), antes);
});

test("com o sha registrado e a branch nele: junta", async () => {
  const { execucao, integracao } = await novaExecucao();
  const parte = await parteComArquivo(execucao, "parte-a", "b.txt", "b\n");
  const registrado = (await git("rev-parse", parte)).trim();
  const resultado = await mergePartIntoIntegration({ raizDoRepo: repo.raiz, branchDaIntegracao: integracao, branchDaParte: parte, shaDaParte: registrado, mensagem: "junta" });
  assert.equal(resultado.juntou, true);
  assert.equal((await git("show", `${integracao}:b.txt`)), "b\n");
});
