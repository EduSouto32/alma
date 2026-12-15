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

async function withWorktree(body, { part = "part-a" } = {}) {
  const repo = await createRepositoryForTest();
  try {
    const data = { repoRoot: repo.root, tempFolder: repo.tempFolder, execution: "exec-1", part };
    const { folder, branch } = await createWorktree(data);
    await body({ repo, data, folder, branch });
  } finally {
    await repo.clean();
  }
}

const commitFile = async (folder, file) => {
  await writeFile(path.join(folder, file), "x\n");
  await git(folder, "add", ".");
  await git(folder, "commit", "-m", `work ${file}`);
};
const branchExists = async (repo, branch) => (await git(repo.root, "branch", "--list", branch)).trim() !== "";

test("refuses to remove with a modified tracked file", () =>
  withWorktree(async ({ data, folder }) => {
    await writeFile(path.join(folder, "a.txt"), "changed\n");
    await assert.rejects(removeWorktree({ ...data, base: "main" }), (e) => e instanceof WorktreeError && /uncommitted changes/.test(e.message));
    assert.equal(existsSync(folder), true);
  }));

test("refuses to remove with an untracked file, even inside a new folder", () =>
  withWorktree(async ({ data, folder }) => {
    await writeFile(path.join(folder, "new.txt"), "x\n");
    await assert.rejects(removeWorktree({ ...data, base: "main" }), /uncommitted changes/);
    assert.equal(existsSync(folder), true);
  }));

test("refuses to remove with a commit that is not in the base and keeps the branch", () =>
  withWorktree(async ({ repo, data, folder, branch }) => {
    await commitFile(folder, "b.txt");
    await assert.rejects(removeWorktree({ ...data, base: "main" }), (e) => e instanceof WorktreeError && /1 commit/.test(e.message));
    assert.equal(existsSync(folder), true);
    assert.equal(await branchExists(repo, branch), true);
  }));

test("an ignored file does not block and is returned in the list of deleted ones", () =>
  withWorktree(async ({ repo, data, folder }) => {
    await appendFile(path.join(repo.root, ".git", "info", "exclude"), "ignoredEntry.txt\nartifacts/\n");
    await writeFile(path.join(folder, "ignoredEntry.txt"), "x\n");
    await mkdir(path.join(folder, "artifacts"));
    await writeFile(path.join(folder, "artifacts", "y.bin"), "y\n");
    const { ignored } = await removeWorktree({ ...data, base: "main" });
    assert.deepEqual([...ignored].sort(), ["artifacts/y.bin", "ignoredEntry.txt"]);
    assert.equal(existsSync(folder), false);
  }));

test("without ignored files, returns an empty list", () =>
  withWorktree(async ({ data }) => {
    assert.deepEqual(await removeWorktree({ ...data, base: "main" }), { ignored: [] });
  }));

test("refuses when the base is the branch itself with an exclusive commit: the commit would be left without another reference", () =>
  withWorktree(async ({ repo, data, folder, branch }) => {
    await commitFile(folder, "b.txt");
    await assert.rejects(removeWorktree({ ...data, base: branch }), (e) => e instanceof WorktreeError && /not in any other reference/.test(e.message));
    assert.equal(existsSync(folder), true);
    assert.equal(await branchExists(repo, branch), true);
  }));

test("refuses when the base is the SHA of the branch tip, and keeps folder and branch", () =>
  withWorktree(async ({ repo, data, folder, branch }) => {
    await commitFile(folder, "b.txt");
    const sha = (await git(folder, "rev-parse", "HEAD")).trim();
    await assert.rejects(removeWorktree({ ...data, base: sha }), (e) => e instanceof WorktreeError && /not in any other reference/.test(e.message));
    assert.equal(existsSync(folder), true);
    assert.equal(await branchExists(repo, branch), true);
  }));

test("removes when the branch's commit is also on a tag", () =>
  withWorktree(async ({ repo, data, folder, branch }) => {
    await commitFile(folder, "b.txt");
    const sha = (await git(folder, "rev-parse", "HEAD")).trim();
    await git(repo.root, "tag", "-a", "-m", "delivery", "delivery", branch);
    await removeWorktree({ ...data, base: "delivery" });
    assert.equal(existsSync(folder), false);
    assert.equal(await branchExists(repo, branch), false);
    assert.equal((await git(repo.root, "rev-parse", "delivery^{commit}")).trim(), sha);
  }));

test("creating and removing with the repo root passed through a link (junction) does not stall the cycle", async () => {
  const repo = await createRepositoryForTest();
  const link = path.join(tmpdir(), `soul-agents-link-${process.pid}-${Date.now()}`);
  try {
    await symlink(path.dirname(repo.root), link, "junction");
    const data = { repoRoot: path.join(link, "repo"), tempFolder: repo.tempFolder, execution: "exec-1", part: "part-a" };
    const { folder } = await createWorktree(data);
    assert.equal(existsSync(folder), true);
    await removeWorktree({ ...data, base: "main" });
    assert.equal(existsSync(folder), false);
  } finally {
    await rm(link, { force: true }).catch(() => unlink(link));
    await repo.clean();
  }
});

test("removes the clean worktree, deletes the branch and the execution's empty folder", () =>
  withWorktree(async ({ repo, data, folder, branch }) => {
    await removeWorktree({ ...data, base: "main" });
    assert.equal(existsSync(folder), false);
    assert.equal(existsSync(path.dirname(folder)), false);
    assert.equal(await branchExists(repo, branch), false);
  }));

test("removes when the commit has already been merged into the base", () =>
  withWorktree(async ({ repo, data, folder, branch }) => {
    await commitFile(folder, "b.txt");
    await git(repo.root, "merge", "--ff-only", branch);
    await removeWorktree({ ...data, base: "main" });
    assert.equal(existsSync(folder), false);
    assert.equal(await branchExists(repo, branch), false);
  }));

test("removes even with the main repository on another unrelated branch (does not depend on its HEAD)", () =>
  withWorktree(async ({ repo, data, folder, branch }) => {
    await git(repo.root, "checkout", "--orphan", "unrelated");
    await git(repo.root, "commit", "--allow-empty", "-m", "other history");
    await removeWorktree({ ...data, base: "main" });
    assert.equal(existsSync(folder), false);
    assert.equal(await branchExists(repo, branch), false);
  }));

test("keeps the execution's folder while another part is still in it", () =>
  withWorktree(async ({ data }) => {
    const { folder: other } = await createWorktree({ ...data, part: "part-b" });
    await removeWorktree({ ...data, base: "main" });
    assert.equal(existsSync(other), true);
  }));

test("refuses a missing base, a base that looks like an option, and a worktree that does not exist", () =>
  withWorktree(async ({ data, folder }) => {
    await assert.rejects(removeWorktree(data), /provide the base/);
    await assert.rejects(removeWorktree({ ...data, base: "--detach" }), (e) => e instanceof WorktreeError && /base/.test(e.message));
    assert.equal(existsSync(folder), true);
    await assert.rejects(removeWorktree({ ...data, part: "other", base: "main" }), /there is no worktree/);
  }));

test("refuses when the branch is in a worktree that is not the contract's folder", async () => {
  const repo = await createRepositoryForTest();
  try {
    const other = path.join(path.dirname(repo.root), "elsewhere");
    await git(repo.root, "worktree", "add", "-b", "soul-agents/exec-1/part-a", other);
    const data = { repoRoot: repo.root, tempFolder: repo.tempFolder, execution: "exec-1", part: "part-a" };
    await assert.rejects(removeWorktree({ ...data, base: "main" }), (e) => e instanceof WorktreeError && /elsewhere/.test(e.message));
    assert.equal(existsSync(other), true);
  } finally {
    await repo.clean();
  }
});

test("with attempt 2, removes only its worktree and branch; the one from attempt 1 stays", () =>
  withWorktree(async ({ repo, data, folder, branch }) => {
    const second = await createWorktree({ ...data, attempt: 2 });
    await removeWorktree({ ...data, attempt: 2, base: "main" });
    assert.equal(existsSync(second.folder), false);
    assert.equal(await branchExists(repo, second.branch), false);
    assert.equal(existsSync(folder), true);
    assert.equal(await branchExists(repo, branch), true);
  }));

test("without informing the attempt, does not touch the worktree of attempt 2", () =>
  withWorktree(async ({ data }) => {
    const second = await createWorktree({ ...data, attempt: 2 });
    await removeWorktree({ ...data, base: "main" });
    assert.equal(existsSync(second.folder), true);
  }));
