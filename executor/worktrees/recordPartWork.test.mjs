import assert from "node:assert/strict";
import { mkdir, rename, rm, symlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { createWorktree } from "./createWorktree.mjs";
import { PartOutOfScopeError } from "./partOutOfScopeError.mjs";
import { runGit } from "./runGit.mjs";
import { recordPartWork } from "./recordPartWork.mjs";
import { createRepositoryForTest } from "./repositoryForTest.mjs";

let repo;
let n = 0;
before(async () => { repo = await createRepositoryForTest(); });
after(() => repo.limpar());
const git = (cwd, ...argumentos) => runGit(argumentos, { cwd });

async function novaParte() {
  const { pasta } = await createWorktree({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao: `exec-${++n}`, parte: "parte-a" });
  return { pasta, base: (await git(pasta, "rev-parse", "HEAD")).trim() };
}
const registrar = ({ pasta, base }, arquivos) => recordPartWork({ pasta, base, arquivos, mensagem: "parte a" });
const commitarPeloAgente = async ({ pasta }, mensagem) => {
  await git(pasta, "add", "--all");
  await git(pasta, "commit", "-m", mensagem);
};
const recusadoPor = (campo, esperado) => (e) => e instanceof PartOutOfScopeError && e[campo].join() === esperado;

test("registra arquivo novo dentro de uma pasta da parte, com a identidade da soul-agents", async () => {
  const parte = await novaParte();
  await mkdir(path.join(parte.pasta, "src"));
  await writeFile(path.join(parte.pasta, "src", "novo.js"), "x\n");
  const resultado = await registrar(parte, ["src/"]);
  assert.equal(resultado.commitou, true);
  assert.deepEqual(resultado.caminhos, ["src/novo.js"]);
  assert.equal((await git(parte.pasta, "rev-parse", "HEAD")).trim(), resultado.sha);
  assert.equal((await git(parte.pasta, "log", "-1", "--format=%an <%ae>|%cn <%ce>|%s")).trim(), "soul-agents <soul-agents@soul-agents.local>|soul-agents <soul-agents@soul-agents.local>|parte a");
  assert.equal((await git(parte.pasta, "status", "--porcelain")).trim(), "");
});

test("a identidade do ambiente do usuário não passa por cima da identidade da soul-agents", async () => {
  const antes = { ...process.env };
  Object.assign(process.env, { GIT_AUTHOR_NAME: "intruso", GIT_AUTHOR_EMAIL: "i@x", GIT_COMMITTER_NAME: "intruso", GIT_COMMITTER_EMAIL: "i@x" });
  try {
    const parte = await novaParte();
    await writeFile(path.join(parte.pasta, "a.txt"), "mudou\n");
    await registrar(parte, ["a.txt"]);
    assert.equal((await git(parte.pasta, "log", "-1", "--format=%an|%cn")).trim(), "soul-agents|soul-agents");
  } finally {
    for (const nome of ["GIT_AUTHOR_NAME", "GIT_AUTHOR_EMAIL", "GIT_COMMITTER_NAME", "GIT_COMMITTER_EMAIL"]) {
      if (antes[nome] === undefined) delete process.env[nome]; else process.env[nome] = antes[nome];
    }
  }
});

test("aceita nome com espaço e acento", async () => {
  const parte = await novaParte();
  await mkdir(path.join(parte.pasta, "pasta com espaço"));
  await writeFile(path.join(parte.pasta, "pasta com espaço", "ação.txt"), "x\n");
  const resultado = await registrar(parte, ["pasta com espaço/"]);
  assert.deepEqual(resultado.caminhos, ["pasta com espaço/ação.txt"]);
});

test("recusa nome com espaço e acento fora do escopo, com o caminho exato", async () => {
  const parte = await novaParte();
  await writeFile(path.join(parte.pasta, "relatório final.txt"), "x\n");
  await assert.rejects(registrar(parte, ["a.txt"]), recusadoPor("foraDoEscopo", "relatório final.txt"));
});

test("registra modificação e remoção de arquivos listados", async () => {
  const parte = await novaParte();
  await writeFile(path.join(parte.pasta, "a.txt"), "mudou\n");
  assert.equal((await registrar(parte, ["a.txt"])).commitou, true);
  await rm(path.join(parte.pasta, "a.txt"));
  assert.equal((await registrar(parte, ["a.txt"])).commitou, true);
});

test("nada mudou: não commita e diz que não estava registrado, com a base como sha", async () => {
  const parte = await novaParte();
  assert.deepEqual(await registrar(parte, ["a.txt"]), { commitou: false, jaRegistrado: false, sha: parte.base });
  assert.equal((await git(parte.pasta, "rev-parse", "HEAD")).trim(), parte.base);
});

test("recusa caminho fora do escopo, lista os caminhos e não commita", async () => {
  const parte = await novaParte();
  await writeFile(path.join(parte.pasta, "a.txt"), "mudou\n");
  await writeFile(path.join(parte.pasta, "intruso.txt"), "x\n");
  await assert.rejects(registrar(parte, ["a.txt"]), recusadoPor("foraDoEscopo", "intruso.txt"));
  assert.equal((await git(parte.pasta, "rev-parse", "HEAD")).trim(), parte.base);
  assert.equal((await git(parte.pasta, "diff", "--cached", "--name-only")).trim(), "", "o índice não fica com o que foi recusado");
});

test("a raiz (\".\") não cobre nada: arquivo fora de qualquer item é recusado", async () => {
  const parte = await novaParte();
  await writeFile(path.join(parte.pasta, "b.txt"), "x\n");
  await assert.rejects(registrar(parte, ["."]), recusadoPor("foraDoEscopo", "b.txt"));
});

test("recusa arquivo de segredo mesmo dentro do escopo", async () => {
  const parte = await novaParte();
  await mkdir(path.join(parte.pasta, "config"));
  await writeFile(path.join(parte.pasta, "config", ".env"), "SEGREDO=1\n");
  await assert.rejects(registrar(parte, ["config/"]), recusadoPor("segredos", "config/.env"));
  await assert.rejects(registrar(parte, ["config/.env"]), recusadoPor("segredos", "config/.env"));
});

test("recusa segredo que o agente já commitou", async () => {
  const parte = await novaParte();
  await writeFile(path.join(parte.pasta, ".env"), "SEGREDO=1\n");
  await commitarPeloAgente(parte, "agente");
  await assert.rejects(registrar(parte, [".env"]), recusadoPor("segredos", ".env"));
});

test("recusa arquivo fora do escopo que o agente já commitou", async () => {
  const parte = await novaParte();
  await writeFile(path.join(parte.pasta, "intruso.txt"), "x\n");
  await commitarPeloAgente(parte, "agente");
  await assert.rejects(registrar(parte, ["a.txt"]), recusadoPor("foraDoEscopo", "intruso.txt"));
});

test("o que o agente já commitou dentro do escopo vira um commit único da soulAgents, filho da base", async () => {
  const parte = await novaParte();
  await writeFile(path.join(parte.pasta, "a.txt"), "mudou\n");
  await commitarPeloAgente(parte, "agente");
  const resultado = await registrar(parte, ["a.txt"]);
  assert.equal(resultado.commitou, true);
  assert.equal((await git(parte.pasta, "rev-list", "--parents", "-n", "1", "HEAD")).trim(), `${resultado.sha} ${parte.base}`);
  assert.equal((await git(parte.pasta, "log", "-1", "--format=%an|%s")).trim(), "soul-agents|parte a");
});

test("segredo commitado e apagado depois não chega à branch da parte", async () => {
  const parte = await novaParte();
  await writeFile(path.join(parte.pasta, ".env"), "SEGREDO=unico-9f3a\n");
  const blobDoSegredo = (await git(parte.pasta, "hash-object", ".env")).trim();
  await commitarPeloAgente(parte, "agente 1");
  await rm(path.join(parte.pasta, ".env"));
  await commitarPeloAgente(parte, "agente 2");
  await writeFile(path.join(parte.pasta, "a.txt"), "legitimo\n");
  const resultado = await registrar(parte, ["a.txt"]);
  assert.equal(resultado.commitou, true);
  assert.equal((await git(parte.pasta, "rev-list", "--parents", "-n", "1", "HEAD")).trim(), `${resultado.sha} ${parte.base}`);
  const alcancaveis = await git(parte.pasta, "rev-list", "--objects", "HEAD");
  assert.equal(alcancaveis.includes(blobDoSegredo), false);
  assert.equal((await git(parte.pasta, "rev-list", "--count", `${parte.base}..HEAD`)).trim(), "1");
});

test("agente que desfaz tudo: a branch volta para a base e nada é commitado", async () => {
  const parte = await novaParte();
  await writeFile(path.join(parte.pasta, "a.txt"), "mudou\n");
  await commitarPeloAgente(parte, "agente 1");
  await git(parte.pasta, "revert", "--no-edit", "HEAD");
  assert.deepEqual(await registrar(parte, ["a.txt"]), { commitou: false, jaRegistrado: false, sha: parte.base });
  assert.equal((await git(parte.pasta, "rev-parse", "HEAD")).trim(), parte.base);
});

test("registrar de novo sem mudança não cria outro commit e devolve o sha já registrado", async () => {
  const parte = await novaParte();
  await writeFile(path.join(parte.pasta, "a.txt"), "mudou\n");
  const primeiro = await registrar(parte, ["a.txt"]);
  assert.deepEqual(await registrar(parte, ["a.txt"]), { commitou: false, jaRegistrado: true, sha: primeiro.sha });
  assert.equal((await git(parte.pasta, "rev-parse", "HEAD")).trim(), primeiro.sha);
});

test("recusa renomeação que sai do escopo", async () => {
  const parte = await novaParte();
  await mkdir(path.join(parte.pasta, "src"));
  await git(parte.pasta, "mv", "a.txt", "src/a.txt");
  await assert.rejects(registrar(parte, ["src/"]), recusadoPor("foraDoEscopo", "a.txt"));
});

test("recusa renomeação sem git mv que sai do escopo", async () => {
  const parte = await novaParte();
  await rename(path.join(parte.pasta, "a.txt"), path.join(parte.pasta, "b.txt"));
  await assert.rejects(registrar(parte, ["b.txt"]), recusadoPor("foraDoEscopo", "a.txt"));
});

test("recusa symlink (modo 120000), mesmo dentro do escopo", async (t) => {
  const parte = await novaParte();
  await mkdir(path.join(parte.pasta, "src"));
  try {
    await symlink("../a.txt", path.join(parte.pasta, "src", "atalho"));
  } catch (erro) {
    if (erro.code !== "EPERM") throw erro;
    t.skip("o sistema não deixa criar symlink sem privilégio (Windows fora do modo desenvolvedor)");
    return;
  }
  await assert.rejects(registrar(parte, ["src/"]), recusadoPor("modosProibidos", "src/atalho"));
});

test("recusa repositório aninhado (modo 160000)", async () => {
  const parte = await novaParte();
  const aninhado = path.join(parte.pasta, "sub");
  await mkdir(aninhado);
  await git(aninhado, "init", "-b", "main");
  await git(aninhado, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "--allow-empty", "-m", "x");
  await assert.rejects(registrar(parte, ["sub/"]), recusadoPor("modosProibidos", "sub"));
});

test("recusa mensagem vazia e base ausente", async () => {
  await assert.rejects(recordPartWork({ pasta: repo.raiz, base: "x", arquivos: [], mensagem: " " }), /mensagem/);
  await assert.rejects(recordPartWork({ pasta: repo.raiz, base: "", arquivos: [], mensagem: "m" }), /base/);
});
