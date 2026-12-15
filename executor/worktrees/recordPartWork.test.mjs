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
after(() => repo.clean());
const git = (cwd, ...args) => runGit(args, { cwd });

async function newPart() {
  const { folder } = await createWorktree({ repoRoot: repo.root, tempFolder: repo.tempFolder, execution: `exec-${++n}`, part: "part-a" });
  return { folder, base: (await git(folder, "rev-parse", "HEAD")).trim() };
}
const record = ({ folder, base }, files) => recordPartWork({ folder, base, files, message: "part a" });
const commitByAgent = async ({ folder }, message) => {
  await git(folder, "add", "--all");
  await git(folder, "commit", "-m", message);
};
const refusedBy = (field, expected) => (e) => e instanceof PartOutOfScopeError && e[field].join() === expected;

test("records a new file inside a part's folder, with the soul-agents identity", async () => {
  const part = await newPart();
  await mkdir(path.join(part.folder, "src"));
  await writeFile(path.join(part.folder, "src", "new.js"), "x\n");
  const result = await record(part, ["src/"]);
  assert.equal(result.committed, true);
  assert.deepEqual(result.filePaths, ["src/new.js"]);
  assert.equal((await git(part.folder, "rev-parse", "HEAD")).trim(), result.sha);
  assert.equal((await git(part.folder, "log", "-1", "--format=%an <%ae>|%cn <%ce>|%s")).trim(), "soul-agents <soul-agents@soul-agents.local>|soul-agents <soul-agents@soul-agents.local>|part a");
  assert.equal((await git(part.folder, "status", "--porcelain")).trim(), "");
});

test("the user's environment identity does not override the soul-agents identity", async () => {
  const previous = { ...process.env };
  Object.assign(process.env, { GIT_AUTHOR_NAME: "intruder", GIT_AUTHOR_EMAIL: "i@x", GIT_COMMITTER_NAME: "intruder", GIT_COMMITTER_EMAIL: "i@x" });
  try {
    const part = await newPart();
    await writeFile(path.join(part.folder, "a.txt"), "changed\n");
    await record(part, ["a.txt"]);
    assert.equal((await git(part.folder, "log", "-1", "--format=%an|%cn")).trim(), "soul-agents|soul-agents");
  } finally {
    for (const name of ["GIT_AUTHOR_NAME", "GIT_AUTHOR_EMAIL", "GIT_COMMITTER_NAME", "GIT_COMMITTER_EMAIL"]) {
      if (previous[name] === undefined) delete process.env[name]; else process.env[name] = previous[name];
    }
  }
});

test("accepts a name with a space and an accent", async () => {
  const part = await newPart();
  await mkdir(path.join(part.folder, "folder with space"));
  await writeFile(path.join(part.folder, "folder with space", "ação.txt"), "x\n");
  const result = await record(part, ["folder with space/"]);
  assert.deepEqual(result.filePaths, ["folder with space/ação.txt"]);
});

test("refuses a name with a space and an accent out of scope, with the exact path", async () => {
  const part = await newPart();
  await writeFile(path.join(part.folder, "résumé final.txt"), "x\n");
  await assert.rejects(record(part, ["a.txt"]), refusedBy("outOfScope", "résumé final.txt"));
});

test("records modification and removal of listed files", async () => {
  const part = await newPart();
  await writeFile(path.join(part.folder, "a.txt"), "changed\n");
  assert.equal((await record(part, ["a.txt"])).committed, true);
  await rm(path.join(part.folder, "a.txt"));
  assert.equal((await record(part, ["a.txt"])).committed, true);
});

test("nothing changed: does not commit and says it was not recorded, with the base as the sha", async () => {
  const part = await newPart();
  assert.deepEqual(await record(part, ["a.txt"]), { committed: false, alreadyRecorded: false, sha: part.base });
  assert.equal((await git(part.folder, "rev-parse", "HEAD")).trim(), part.base);
});

test("refuses a path out of scope, lists the paths and does not commit", async () => {
  const part = await newPart();
  await writeFile(path.join(part.folder, "a.txt"), "changed\n");
  await writeFile(path.join(part.folder, "intruder.txt"), "x\n");
  await assert.rejects(record(part, ["a.txt"]), refusedBy("outOfScope", "intruder.txt"));
  assert.equal((await git(part.folder, "rev-parse", "HEAD")).trim(), part.base);
  assert.equal((await git(part.folder, "diff", "--cached", "--name-only")).trim(), "", "the index does not keep what was refused");
});

test("the root (\".\") covers nothing: a file outside any item is refused", async () => {
  const part = await newPart();
  await writeFile(path.join(part.folder, "b.txt"), "x\n");
  await assert.rejects(record(part, ["."]), refusedBy("outOfScope", "b.txt"));
});

test("refuses a secret file even within scope", async () => {
  const part = await newPart();
  await mkdir(path.join(part.folder, "config"));
  await writeFile(path.join(part.folder, "config", ".env"), "SECRET=1\n");
  await assert.rejects(record(part, ["config/"]), refusedBy("secrets", "config/.env"));
  await assert.rejects(record(part, ["config/.env"]), refusedBy("secrets", "config/.env"));
});

test("refuses a secret that the agent already committed", async () => {
  const part = await newPart();
  await writeFile(path.join(part.folder, ".env"), "SECRET=1\n");
  await commitByAgent(part, "agent");
  await assert.rejects(record(part, [".env"]), refusedBy("secrets", ".env"));
});

test("refuses a file out of scope that the agent already committed", async () => {
  const part = await newPart();
  await writeFile(path.join(part.folder, "intruder.txt"), "x\n");
  await commitByAgent(part, "agent");
  await assert.rejects(record(part, ["a.txt"]), refusedBy("outOfScope", "intruder.txt"));
});

test("what the agent already committed within scope becomes a single soul-agents commit, a child of the base", async () => {
  const part = await newPart();
  await writeFile(path.join(part.folder, "a.txt"), "changed\n");
  await commitByAgent(part, "agent");
  const result = await record(part, ["a.txt"]);
  assert.equal(result.committed, true);
  assert.equal((await git(part.folder, "rev-list", "--parents", "-n", "1", "HEAD")).trim(), `${result.sha} ${part.base}`);
  assert.equal((await git(part.folder, "log", "-1", "--format=%an|%s")).trim(), "soul-agents|part a");
});

test("a secret committed and deleted later does not reach the part's branch", async () => {
  const part = await newPart();
  await writeFile(path.join(part.folder, ".env"), "SECRET=unique-9f3a\n");
  const secretBlob = (await git(part.folder, "hash-object", ".env")).trim();
  await commitByAgent(part, "agent 1");
  await rm(path.join(part.folder, ".env"));
  await commitByAgent(part, "agent 2");
  await writeFile(path.join(part.folder, "a.txt"), "legitimate\n");
  const result = await record(part, ["a.txt"]);
  assert.equal(result.committed, true);
  assert.equal((await git(part.folder, "rev-list", "--parents", "-n", "1", "HEAD")).trim(), `${result.sha} ${part.base}`);
  const reachable = await git(part.folder, "rev-list", "--objects", "HEAD");
  assert.equal(reachable.includes(secretBlob), false);
  assert.equal((await git(part.folder, "rev-list", "--count", `${part.base}..HEAD`)).trim(), "1");
});

test("agent that undoes everything: the branch goes back to the base and nothing is committed", async () => {
  const part = await newPart();
  await writeFile(path.join(part.folder, "a.txt"), "changed\n");
  await commitByAgent(part, "agent 1");
  await git(part.folder, "revert", "--no-edit", "HEAD");
  assert.deepEqual(await record(part, ["a.txt"]), { committed: false, alreadyRecorded: false, sha: part.base });
  assert.equal((await git(part.folder, "rev-parse", "HEAD")).trim(), part.base);
});

test("recording again without a change does not create another commit and returns the already recorded sha", async () => {
  const part = await newPart();
  await writeFile(path.join(part.folder, "a.txt"), "changed\n");
  const first = await record(part, ["a.txt"]);
  assert.deepEqual(await record(part, ["a.txt"]), { committed: false, alreadyRecorded: true, sha: first.sha });
  assert.equal((await git(part.folder, "rev-parse", "HEAD")).trim(), first.sha);
});

test("refuses a rename that leaves the scope", async () => {
  const part = await newPart();
  await mkdir(path.join(part.folder, "src"));
  await git(part.folder, "mv", "a.txt", "src/a.txt");
  await assert.rejects(record(part, ["src/"]), refusedBy("outOfScope", "a.txt"));
});

test("refuses a rename without git mv that leaves the scope", async () => {
  const part = await newPart();
  await rename(path.join(part.folder, "a.txt"), path.join(part.folder, "b.txt"));
  await assert.rejects(record(part, ["b.txt"]), refusedBy("outOfScope", "a.txt"));
});

test("refuses a symlink (mode 120000), even within scope", async (t) => {
  const part = await newPart();
  await mkdir(path.join(part.folder, "src"));
  try {
    await symlink("../a.txt", path.join(part.folder, "src", "shortcut"));
  } catch (error) {
    if (error.code !== "EPERM") throw error;
    t.skip("the system does not allow creating a symlink without privilege (Windows outside developer mode)");
    return;
  }
  await assert.rejects(record(part, ["src/"]), refusedBy("forbiddenModes", "src/shortcut"));
});

test("refuses a nested repository (mode 160000)", async () => {
  const part = await newPart();
  const nested = path.join(part.folder, "sub");
  await mkdir(nested);
  await git(nested, "init", "-b", "main");
  await git(nested, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "--allow-empty", "-m", "x");
  await assert.rejects(record(part, ["sub/"]), refusedBy("forbiddenModes", "sub"));
});

test("refuses an empty message and a missing base", async () => {
  await assert.rejects(recordPartWork({ folder: repo.root, base: "x", files: [], message: " " }), /message/);
  await assert.rejects(recordPartWork({ folder: repo.root, base: "", files: [], message: "m" }), /base/);
});
