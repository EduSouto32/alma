import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { machineForTest } from "./machineForTest.mjs";
import { syncMemory } from "./sharedMemory.mjs";
import { pathSlug } from "./pathSlug.mjs";

const created = [];
after(() => created.forEach(({ root }) => rmSync(root, { recursive: true, force: true })));
const NOW = new Date("2026-01-02T03:04:05Z");
const BACKUP = "memory.before-soul-agents-2026-01-02-030405";

/** A machine with two Claude profiles and a git repository called `product`. */
function machine(name) {
  const locations = machineForTest(name);
  created.push(locations);
  const profiles = ["account1", "account2"].map((account) => join(locations.orcaProfiles, account, "home"));
  profiles.forEach((profile) => mkdirSync(join(profile, "projects"), { recursive: true }));
  const repository = join(locations.root, "projects", "product");
  mkdirSync(repository, { recursive: true });
  execFileSync("git", ["init", "-q"], { cwd: repository });
  return { ...locations, profiles, repository };
}

/** A project slug in a profile, with the transcript that gives the cwd and the given memory (no memory if null). */
function slug(profile, name, cwd, memory) {
  const folder = join(profile, "projects", name);
  mkdirSync(folder, { recursive: true });
  if (cwd !== null) writeFileSync(join(folder, "s.jsonl"), `${JSON.stringify({ cwd })}\n`);
  if (memory) {
    mkdirSync(join(folder, "memory"));
    for (const [file, text] of Object.entries(memory)) writeFileSync(join(folder, "memory", file), text);
  }
  return join(folder, "memory");
}

const run = (m, extra = {}) => syncMemory({ claudeFolders: m.profiles, sharedMemory: m.sharedMemory, now: NOW, ...extra });
const isLink = (path) => lstatSync(path).isSymbolicLink();
const shared = (m) => join(m.sharedMemory, "product");

test("first run: merges the memory of the profiles into the shared folder, links the junctions and keeps the original", () => {
  const m = machine("memory-first");
  const memory1 = slug(m.profiles[0], "slug-product", m.repository, { "a.md": "A", "MEMORY.md": "- [A](a.md)\n" });
  const memory2 = slug(m.profiles[1], "slug-product", m.repository, { "b.md": "B", "MEMORY.md": "- [B](b.md)\n" });
  const changes = run(m);
  assert.equal(changes.length, 2);
  assert.ok(changes.every((phrase) => phrase.startsWith("Memory: ")));
  assert.deepEqual(readdirSync(shared(m)).sort(), ["MEMORY.md", "a.md", "b.md"]);
  assert.equal(readFileSync(join(shared(m), "MEMORY.md"), "utf8"), "- [A](a.md)\n- [B](b.md)\n");
  assert.ok(isLink(memory1) && isLink(memory2));
  assert.equal(readFileSync(join(memory2, "a.md"), "utf8"), "A");
  assert.equal(readFileSync(join(memory1, "..", BACKUP, "a.md"), "utf8"), "A");
  assert.equal(existsSync(join(m.sharedMemory, ".lock")), false, "the lock is released at the end");
});

test("second run without change: silence and nothing new on disk", () => {
  const m = machine("memory-second");
  slug(m.profiles[0], "slug-product", m.repository, { "a.md": "A" });
  run(m);
  const before = readdirSync(join(m.profiles[0], "projects", "slug-product")).sort();
  assert.deepEqual(run(m), []);
  assert.deepEqual(readdirSync(join(m.profiles[0], "projects", "slug-product")).sort(), before);
});

test("slug without memory/: does not create a folder or a junction, nor look for the cwd; when Claude creates the folder, the next run links it", () => {
  const m = machine("memory-no-folder");
  const memory = slug(m.profiles[0], "slug-product", m.repository, null);
  assert.deepEqual(run(m), []);
  assert.equal(existsSync(memory), false);
  assert.equal(existsSync(shared(m)), false);
  mkdirSync(memory);
  writeFileSync(join(memory, "a.md"), "A");
  assert.equal(run(m).length, 1);
  assert.ok(isLink(memory));
  assert.equal(readFileSync(join(shared(m), "a.md"), "utf8"), "A");
});

test("name collision: keeps both files, points the conflict in MEMORY.md and reports it", () => {
  const m = machine("memory-collision");
  slug(m.profiles[0], "slug-product", m.repository, { "fact.md": "version 1", "MEMORY.md": "- [Fact](fact.md) — thus\n" });
  slug(m.profiles[1], "slug-product", m.repository, { "fact.md": "version 2" });
  const changes = run(m);
  assert.equal(readFileSync(join(shared(m), "fact.md"), "utf8"), "version 1");
  assert.equal(readFileSync(join(shared(m), "fact.conflict-1.md"), "utf8"), "version 2");
  assert.equal(
    readFileSync(join(shared(m), "MEMORY.md"), "utf8"),
    "- [Fact](fact.md) — thus\n- [Fact](fact.conflict-1.md) — thus (conflict)\n",
  );
  assert.ok(changes.some((phrase) => phrase.includes("different content") && phrase.includes("fact.conflict-1.md")));
  assert.deepEqual(run(m), []);
});

test("two slugs of the same repository merge into the same destination", () => {
  const m = machine("memory-two-slugs");
  slug(m.profiles[0], "C--projetos-produto", m.repository, { "a.md": "A" });
  slug(m.profiles[0], "x-worktree-product", m.repository, { "b.md": "B" });
  run(m);
  assert.deepEqual(readdirSync(shared(m)).sort(), ["a.md", "b.md"]);
});

test("non-empty memory without a key (no cwd, path gone, outside git): one warning per slug, and nothing is touched", () => {
  const m = machine("memory-no-key");
  const loose = join(m.root, "projects", "loose");
  mkdirSync(loose);
  const memories = [
    slug(m.profiles[0], "no-cwd", null, { "a.md": "A" }),
    slug(m.profiles[0], "vanished", join(m.root, "projects", "deleted"), { "a.md": "A" }),
    slug(m.profiles[0], "no-git", loose, { "a.md": "A" }),
    slug(m.profiles[1], "no-git", loose, { "a.md": "A" }),
  ];
  const changes = run(m);
  assert.equal(changes.length, 3);
  for (const name of ["no-cwd", "vanished", "no-git"]) assert.equal(changes.filter((f) => f.includes(`of ${name} `)).length, 1, name);
  for (const memory of memories) {
    assert.equal(isLink(memory), false);
    assert.equal(readFileSync(join(memory, "a.md"), "utf8"), "A");
  }
});

test("empty memory without a key: silence", () => {
  const m = machine("memory-empty-no-key");
  slug(m.profiles[0], "no-cwd", null, {});
  assert.deepEqual(run(m), []);
});

test("a slug without a key in one profile does not mask the same slug in another profile", () => {
  const m = machine("memory-cache");
  slug(m.profiles[0], "slug-product", null, { "a.md": "A" });
  const memory2 = slug(m.profiles[1], "slug-product", m.repository, { "b.md": "B" });
  const changes = run(m);
  assert.ok(isLink(memory2));
  assert.equal(changes.filter((f) => f.includes("stayed out of the shared folder")).length, 1);
});

test("a profile without the projects folder: nothing to do, and the shared folder is not even created", () => {
  const m = machine("memory-no-projects");
  m.profiles.forEach((profile) => rmSync(join(profile, "projects"), { recursive: true }));
  assert.deepEqual(run(m), []);
  assert.equal(existsSync(m.sharedMemory), false);
});

test("junction whose target is gone: recreates the destination folder silently", () => {
  const m = machine("memory-target-gone");
  const memory = slug(m.profiles[0], "slug-product", m.repository, { "a.md": "A" });
  run(m);
  rmSync(shared(m), { recursive: true });
  assert.deepEqual(run(m), []);
  assert.ok(existsSync(shared(m)));
  writeFileSync(join(memory, "new.md"), "N");
  assert.ok(existsSync(join(shared(m), "new.md")));
});

test("junction pointing somewhere else: one warning and nothing is touched", () => {
  const m = machine("memory-target-other");
  const other = join(m.root, "other");
  mkdirSync(other);
  const memory = slug(m.profiles[0], "slug-product", m.repository, null);
  symlinkSync(other, memory, "junction");
  const changes = run(m);
  assert.equal(changes.length, 1);
  assert.match(changes[0], /points to .*left alone/);
  assert.equal(existsSync(shared(m)), false);
});

test("a failure in one profile becomes a warning and the others carry on", () => {
  const m = machine("memory-profile-fails");
  rmSync(join(m.profiles[0], "projects"), { recursive: true });
  writeFileSync(join(m.profiles[0], "projects"), "not a folder");
  const memory2 = slug(m.profiles[1], "slug-product", m.repository, { "a.md": "A" });
  const changes = run(m);
  assert.ok(changes.some((f) => f.includes("failed in profile")));
  assert.ok(isLink(memory2));
});

test("a link entry inside memory/: a warning, and the data stays in the backup", () => {
  const m = machine("memory-entry-link");
  const memory = slug(m.profiles[0], "slug-product", m.repository, { "a.md": "A" });
  symlinkSync(m.repository, join(memory, "shortcut"), "junction");
  const changes = run(m);
  assert.ok(changes.some((f) => f.includes("neither a file nor a folder") && f.includes("shortcut")));
  assert.equal(existsSync(join(shared(m), "shortcut")), false);
  assert.equal(readFileSync(join(shared(m), "a.md"), "utf8"), "A");
  assert.ok(lstatSync(join(memory, "..", BACKUP, "shortcut")).isSymbolicLink());
});

test("the junction fails after the folder left its place: the next run recovers without losing anything", () => {
  const m = machine("memory-fails-midway");
  const memory = slug(m.profiles[0], "slug-product", m.repository, { "a.md": "A" });
  const changes = run(m, { link: () => { throw new Error("disk full"); } });
  assert.ok(changes.some((f) => f.includes("failed") && f.includes("disk full")));
  assert.equal(existsSync(memory), false);
  assert.equal(readFileSync(join(memory, "..", BACKUP, "a.md"), "utf8"), "A");
  assert.equal(existsSync(join(m.sharedMemory, ".lock")), false, "the lock is released even on failure");

  assert.equal(run(m).length, 1);
  assert.ok(isLink(memory));
  assert.equal(readFileSync(join(shared(m), "a.md"), "utf8"), "A");
  assert.deepEqual(run(m), []);
});

test("Claude recreates memory/ in the middle of the swap: the next run merges both folders", () => {
  const m = machine("memory-reappears");
  const memory = slug(m.profiles[0], "slug-product", m.repository, { "a.md": "A" });
  const linkAndReappear = () => {
    mkdirSync(memory);
    writeFileSync(join(memory, "during.md"), "D");
    return "linked";
  };
  assert.ok(run(m, { link: linkAndReappear }).some((f) => f.includes("reappeared")));
  assert.equal(run(m, { now: new Date("2026-01-02T03:04:06Z") }).length, 1);
  assert.ok(isLink(memory));
  assert.deepEqual(readdirSync(shared(m)).sort(), ["a.md", "during.md"]);
});

test("lock taken: skips silently without touching anything; an orphaned lock is taken over", () => {
  const m = machine("memory-lock");
  const memory = slug(m.profiles[0], "slug-product", m.repository, { "a.md": "A" });
  const lock = join(m.sharedMemory, ".lock");
  mkdirSync(lock, { recursive: true });
  const inUse = { now: new Date(Date.now() + 1000) };
  assert.deepEqual(run(m, inUse), []);
  assert.equal(isLink(memory), false);
  const old = new Date("2020-01-01T00:00:00Z");
  utimesSync(lock, old, old);
  assert.equal(run(m, inUse).length, 1);
  assert.ok(isLink(memory));
});

/** The `product` repository with one commit and a worktree outside it (like the ones Orca makes); returns the path of the worktree. */
function withWorktree(m) {
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: m.repository, stdio: "ignore" });
  git("commit", "-q", "--allow-empty", "-m", "x");
  const worktree = join(m.root, "orca", "product-wt");
  git("worktree", "add", "-q", worktree, "-b", "branch");
  return worktree;
}

test("memory in the main's slug, without a transcript, and sessions in a worktree's slug: links by the worktree's key", () => {
  const m = machine("memory-main-by-worktree");
  const worktree = withWorktree(m);
  const memory = slug(m.profiles[0], pathSlug(m.repository), null, { "a.md": "A" });
  slug(m.profiles[1], pathSlug(worktree), worktree, null);
  const changes = run(m);
  assert.equal(changes.length, 1);
  assert.ok(isLink(memory));
  assert.equal(readFileSync(join(shared(m), "a.md"), "utf8"), "A");
  assert.deepEqual(run(m), []);
});

test("the main's slug is found without distinguishing uppercase from lowercase", () => {
  const m = machine("memory-main-case");
  const worktree = withWorktree(m);
  const memory = slug(m.profiles[0], pathSlug(m.repository).toUpperCase(), null, { "a.md": "A" });
  slug(m.profiles[0], pathSlug(worktree), worktree, null);
  run(m);
  assert.ok(isLink(memory));
});

test("a slug without a transcript that no worktree explains keeps the warning of memory outside the shared folder", () => {
  const m = machine("memory-main-unknown");
  slug(m.profiles[0], "any-slug", null, { "a.md": "A" });
  assert.ok(run(m).some((f) => f.includes("stayed out of the shared folder")));
});

test("backups named by the version before the rename: one without a mark is merged, one with the old mark is left alone", () => {
  const m = machine("memory-legacy-backup");
  const memory = slug(m.profiles[0], "slug-product", m.repository, { "a.md": "A" });
  const pending = join(memory, "..", "memory.antes-da-alma-2025-12-11-171742");
  const merged = join(memory, "..", "memory.antes-da-alma-2025-12-10-090000");
  mkdirSync(pending);
  writeFileSync(join(pending, "old.md"), "O");
  mkdirSync(merged);
  writeFileSync(join(merged, "gone.md"), "G");
  writeFileSync(join(merged, ".mesclada-na-memoria-comum"), "");
  run(m);
  assert.deepEqual(readdirSync(shared(m)).sort(), ["a.md", "old.md"]);
  assert.ok(existsSync(join(pending, ".merged-into-shared-memory")));
});
