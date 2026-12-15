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
const git = (cwd, ...args) => runGit(args, { cwd });

async function newPart() {
  const { pasta } = await createWorktree({ raizDoRepo: repo.raiz, pastaTemporaria: repo.pastaTemporaria, execucao: `exec-${++n}`, parte: "parte-a" });
  return { pasta, base: (await git(pasta, "rev-parse", "HEAD")).trim() };
}
const record = ({ pasta, base }, files) => recordPartWork({ pasta, base, arquivos: files, mensagem: "parte a" });
const commitByAgent = async ({ pasta }, message) => {
  await git(pasta, "add", "--all");
  await git(pasta, "commit", "-m", message);
};
const refusedBy = (field, expected) => (e) => e instanceof PartOutOfScopeError && e[field].join() === expected;

test("records a new file inside a part's folder, with the soul-agents identity", async () => {
  const parte = await newPart();
  await mkdir(path.join(parte.pasta, "src"));
  await writeFile(path.join(parte.pasta, "src", "novo.js"), "x\n");
  const result = await record(parte, ["src/"]);
  assert.equal(result.commitou, true);
  assert.deepEqual(result.caminhos, ["src/novo.js"]);
  assert.equal((await git(parte.pasta, "rev-parse", "HEAD")).trim(), result.sha);
  assert.equal((await git(parte.pasta, "log", "-1", "--format=%an <%ae>|%cn <%ce>|%s")).trim(), "soul-agents <soul-agents@soul-agents.local>|soul-agents <soul-agents@soul-agents.local>|parte a");
  assert.equal((await git(parte.pasta, "status", "--porcelain")).trim(), "");
});

test("the user's environment identity does not override the soul-agents identity", async () => {
  const previous = { ...process.env };
  Object.assign(process.env, { GIT_AUTHOR_NAME: "intruso", GIT_AUTHOR_EMAIL: "i@x", GIT_COMMITTER_NAME: "intruso", GIT_COMMITTER_EMAIL: "i@x" });
  try {
    const parte = await newPart();
    await writeFile(path.join(parte.pasta, "a.txt"), "mudou\n");
    await record(parte, ["a.txt"]);
    assert.equal((await git(parte.pasta, "log", "-1", "--format=%an|%cn")).trim(), "soul-agents|soul-agents");
  } finally {
    for (const name of ["GIT_AUTHOR_NAME", "GIT_AUTHOR_EMAIL", "GIT_COMMITTER_NAME", "GIT_COMMITTER_EMAIL"]) {
      if (previous[name] === undefined) delete process.env[name]; else process.env[name] = previous[name];
    }
  }
});

test("accepts a name with a space and an accent", async () => {
  const parte = await newPart();
  await mkdir(path.join(parte.pasta, "pasta com espaço"));
  await writeFile(path.join(parte.pasta, "pasta com espaço", "ação.txt"), "x\n");
  const result = await record(parte, ["pasta com espaço/"]);
  assert.deepEqual(result.caminhos, ["pasta com espaço/ação.txt"]);
});

test("refuses a name with a space and an accent out of scope, with the exact path", async () => {
  const parte = await newPart();
  await writeFile(path.join(parte.pasta, "relatório final.txt"), "x\n");
  await assert.rejects(record(parte, ["a.txt"]), refusedBy("foraDoEscopo", "relatório final.txt"));
});

test("records modification and removal of listed files", async () => {
  const parte = await newPart();
  await writeFile(path.join(parte.pasta, "a.txt"), "mudou\n");
  assert.equal((await record(parte, ["a.txt"])).commitou, true);
  await rm(path.join(parte.pasta, "a.txt"));
  assert.equal((await record(parte, ["a.txt"])).commitou, true);
});

test("nothing changed: does not commit and says it was not recorded, with the base as the sha", async () => {
  const parte = await newPart();
  assert.deepEqual(await record(parte, ["a.txt"]), { commitou: false, jaRegistrado: false, sha: parte.base });
  assert.equal((await git(parte.pasta, "rev-parse", "HEAD")).trim(), parte.base);
});

test("refuses a path out of scope, lists the paths and does not commit", async () => {
  const parte = await newPart();
  await writeFile(path.join(parte.pasta, "a.txt"), "mudou\n");
  await writeFile(path.join(parte.pasta, "intruso.txt"), "x\n");
  await assert.rejects(record(parte, ["a.txt"]), refusedBy("foraDoEscopo", "intruso.txt"));
  assert.equal((await git(parte.pasta, "rev-parse", "HEAD")).trim(), parte.base);
  assert.equal((await git(parte.pasta, "diff", "--cached", "--name-only")).trim(), "", "the index does not keep what was refused");
});

test("the root (\".\") covers nothing: a file outside any item is refused", async () => {
  const parte = await newPart();
  await writeFile(path.join(parte.pasta, "b.txt"), "x\n");
  await assert.rejects(record(parte, ["."]), refusedBy("foraDoEscopo", "b.txt"));
});

test("refuses a secret file even within scope", async () => {
  const parte = await newPart();
  await mkdir(path.join(parte.pasta, "config"));
  await writeFile(path.join(parte.pasta, "config", ".env"), "SEGREDO=1\n");
  await assert.rejects(record(parte, ["config/"]), refusedBy("segredos", "config/.env"));
  await assert.rejects(record(parte, ["config/.env"]), refusedBy("segredos", "config/.env"));
});

test("refuses a secret that the agent already committed", async () => {
  const parte = await newPart();
  await writeFile(path.join(parte.pasta, ".env"), "SEGREDO=1\n");
  await commitByAgent(parte, "agent");
  await assert.rejects(record(parte, [".env"]), refusedBy("segredos", ".env"));
});

test("refuses a file out of scope that the agent already committed", async () => {
  const parte = await newPart();
  await writeFile(path.join(parte.pasta, "intruso.txt"), "x\n");
  await commitByAgent(parte, "agent");
  await assert.rejects(record(parte, ["a.txt"]), refusedBy("foraDoEscopo", "intruso.txt"));
});

test("what the agent already committed within scope becomes a single soul-agents commit, a child of the base", async () => {
  const parte = await newPart();
  await writeFile(path.join(parte.pasta, "a.txt"), "mudou\n");
  await commitByAgent(parte, "agent");
  const result = await record(parte, ["a.txt"]);
  assert.equal(result.commitou, true);
  assert.equal((await git(parte.pasta, "rev-list", "--parents", "-n", "1", "HEAD")).trim(), `${result.sha} ${parte.base}`);
  assert.equal((await git(parte.pasta, "log", "-1", "--format=%an|%s")).trim(), "soul-agents|parte a");
});

test("a secret committed and deleted later does not reach the part's branch", async () => {
  const parte = await newPart();
  await writeFile(path.join(parte.pasta, ".env"), "SEGREDO=unico-9f3a\n");
  const secretBlob = (await git(parte.pasta, "hash-object", ".env")).trim();
  await commitByAgent(parte, "agent 1");
  await rm(path.join(parte.pasta, ".env"));
  await commitByAgent(parte, "agent 2");
  await writeFile(path.join(parte.pasta, "a.txt"), "legitimo\n");
  const result = await record(parte, ["a.txt"]);
  assert.equal(result.commitou, true);
  assert.equal((await git(parte.pasta, "rev-list", "--parents", "-n", "1", "HEAD")).trim(), `${result.sha} ${parte.base}`);
  const reachable = await git(parte.pasta, "rev-list", "--objects", "HEAD");
  assert.equal(reachable.includes(secretBlob), false);
  assert.equal((await git(parte.pasta, "rev-list", "--count", `${parte.base}..HEAD`)).trim(), "1");
});

test("agent that undoes everything: the branch goes back to the base and nothing is committed", async () => {
  const parte = await newPart();
  await writeFile(path.join(parte.pasta, "a.txt"), "mudou\n");
  await commitByAgent(parte, "agent 1");
  await git(parte.pasta, "revert", "--no-edit", "HEAD");
  assert.deepEqual(await record(parte, ["a.txt"]), { commitou: false, jaRegistrado: false, sha: parte.base });
  assert.equal((await git(parte.pasta, "rev-parse", "HEAD")).trim(), parte.base);
});

test("recording again without a change does not create another commit and returns the already recorded sha", async () => {
  const parte = await newPart();
  await writeFile(path.join(parte.pasta, "a.txt"), "mudou\n");
  const first = await record(parte, ["a.txt"]);
  assert.deepEqual(await record(parte, ["a.txt"]), { commitou: false, jaRegistrado: true, sha: first.sha });
  assert.equal((await git(parte.pasta, "rev-parse", "HEAD")).trim(), first.sha);
});

test("refuses a rename that leaves the scope", async () => {
  const parte = await newPart();
  await mkdir(path.join(parte.pasta, "src"));
  await git(parte.pasta, "mv", "a.txt", "src/a.txt");
  await assert.rejects(record(parte, ["src/"]), refusedBy("foraDoEscopo", "a.txt"));
});

test("refuses a rename without git mv that leaves the scope", async () => {
  const parte = await newPart();
  await rename(path.join(parte.pasta, "a.txt"), path.join(parte.pasta, "b.txt"));
  await assert.rejects(record(parte, ["b.txt"]), refusedBy("foraDoEscopo", "a.txt"));
});

test("refuses a symlink (mode 120000), even within scope", async (t) => {
  const parte = await newPart();
  await mkdir(path.join(parte.pasta, "src"));
  try {
    await symlink("../a.txt", path.join(parte.pasta, "src", "atalho"));
  } catch (error) {
    if (error.code !== "EPERM") throw error;
    t.skip("the system does not allow creating a symlink without privilege (Windows outside developer mode)");
    return;
  }
  await assert.rejects(record(parte, ["src/"]), refusedBy("modosProibidos", "src/atalho"));
});

test("refuses a nested repository (mode 160000)", async () => {
  const parte = await newPart();
  const nested = path.join(parte.pasta, "sub");
  await mkdir(nested);
  await git(nested, "init", "-b", "main");
  await git(nested, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "--allow-empty", "-m", "x");
  await assert.rejects(record(parte, ["sub/"]), refusedBy("modosProibidos", "sub"));
});

test("refuses an empty message and a missing base", async () => {
  await assert.rejects(recordPartWork({ pasta: repo.raiz, base: "x", arquivos: [], mensagem: " " }), /message/);
  await assert.rejects(recordPartWork({ pasta: repo.raiz, base: "", arquivos: [], mensagem: "m" }), /base/);
});
