import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { machineForTest } from "./machineForTest.mjs";
import { syncMemory } from "./sharedMemory.mjs";
import { pathSlug } from "./pathSlug.mjs";

const created = [];
after(() => created.forEach(({ raiz }) => rmSync(raiz, { recursive: true, force: true })));
const NOW = new Date("2026-01-02T03:04:05Z");
const BACKUP = "memory.before-soul-agents-2026-01-02-030405";

/** A machine with two Claude profiles and a git repository called `produto`. */
function machine(name) {
  const locations = machineForTest(name);
  created.push(locations);
  const profiles = ["conta1", "conta2"].map((account) => join(locations.perfisDoOrca, account, "home"));
  profiles.forEach((profile) => mkdirSync(join(profile, "projects"), { recursive: true }));
  const repository = join(locations.raiz, "projetos", "produto");
  mkdirSync(repository, { recursive: true });
  execFileSync("git", ["init", "-q"], { cwd: repository });
  return { ...locations, perfis: profiles, repositorio: repository };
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

const run = (m, extra = {}) => syncMemory({ claudeFolders: m.perfis, sharedMemory: m.sharedMemory, agora: NOW, ...extra });
const isLink = (path) => lstatSync(path).isSymbolicLink();
const shared = (m) => join(m.sharedMemory, "produto");

test("first run: merges the memory of the profiles into the shared folder, links the junctions and keeps the original", () => {
  const m = machine("memoria-primeira");
  const memory1 = slug(m.perfis[0], "slug-produto", m.repositorio, { "a.md": "A", "MEMORY.md": "- [A](a.md)\n" });
  const memory2 = slug(m.perfis[1], "slug-produto", m.repositorio, { "b.md": "B", "MEMORY.md": "- [B](b.md)\n" });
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
  const m = machine("memoria-segunda");
  slug(m.perfis[0], "slug-produto", m.repositorio, { "a.md": "A" });
  run(m);
  const before = readdirSync(join(m.perfis[0], "projects", "slug-produto")).sort();
  assert.deepEqual(run(m), []);
  assert.deepEqual(readdirSync(join(m.perfis[0], "projects", "slug-produto")).sort(), before);
});

test("slug without memory/: does not create a folder or a junction, nor look for the cwd; when Claude creates the folder, the next run links it", () => {
  const m = machine("memoria-sem-pasta");
  const memory = slug(m.perfis[0], "slug-produto", m.repositorio, null);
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
  const m = machine("memoria-colisao");
  slug(m.perfis[0], "slug-produto", m.repositorio, { "fato.md": "versão 1", "MEMORY.md": "- [Fato](fato.md) — assim\n" });
  slug(m.perfis[1], "slug-produto", m.repositorio, { "fato.md": "versão 2" });
  const changes = run(m);
  assert.equal(readFileSync(join(shared(m), "fato.md"), "utf8"), "versão 1");
  assert.equal(readFileSync(join(shared(m), "fato.conflito-1.md"), "utf8"), "versão 2");
  assert.equal(
    readFileSync(join(shared(m), "MEMORY.md"), "utf8"),
    "- [Fato](fato.md) — assim\n- [Fato](fato.conflito-1.md) — assim (conflito)\n",
  );
  assert.ok(changes.some((phrase) => phrase.includes("different content") && phrase.includes("fato.conflito-1.md")));
  assert.deepEqual(run(m), []);
});

test("two slugs of the same repository merge into the same destination", () => {
  const m = machine("memoria-dois-slugs");
  slug(m.perfis[0], "C--projetos-produto", m.repositorio, { "a.md": "A" });
  slug(m.perfis[0], "x-worktree-produto", m.repositorio, { "b.md": "B" });
  run(m);
  assert.deepEqual(readdirSync(shared(m)).sort(), ["a.md", "b.md"]);
});

test("non-empty memory without a key (no cwd, path gone, outside git): one warning per slug, and nothing is touched", () => {
  const m = machine("memoria-sem-chave");
  const loose = join(m.raiz, "projetos", "solta");
  mkdirSync(loose);
  const memories = [
    slug(m.perfis[0], "sem-cwd", null, { "a.md": "A" }),
    slug(m.perfis[0], "sumiu", join(m.raiz, "projetos", "apagada"), { "a.md": "A" }),
    slug(m.perfis[0], "sem-git", loose, { "a.md": "A" }),
    slug(m.perfis[1], "sem-git", loose, { "a.md": "A" }),
  ];
  const changes = run(m);
  assert.equal(changes.length, 3);
  for (const name of ["sem-cwd", "sumiu", "sem-git"]) assert.equal(changes.filter((f) => f.includes(`of ${name} `)).length, 1, name);
  for (const memory of memories) {
    assert.equal(isLink(memory), false);
    assert.equal(readFileSync(join(memory, "a.md"), "utf8"), "A");
  }
});

test("empty memory without a key: silence", () => {
  const m = machine("memoria-vazia-sem-chave");
  slug(m.perfis[0], "sem-cwd", null, {});
  assert.deepEqual(run(m), []);
});

test("a slug without a key in one profile does not mask the same slug in another profile", () => {
  const m = machine("memoria-cache");
  slug(m.perfis[0], "slug-produto", null, { "a.md": "A" });
  const memory2 = slug(m.perfis[1], "slug-produto", m.repositorio, { "b.md": "B" });
  const changes = run(m);
  assert.ok(isLink(memory2));
  assert.equal(changes.filter((f) => f.includes("stayed out of the shared folder")).length, 1);
});

test("a profile without the projects folder: nothing to do, and the shared folder is not even created", () => {
  const m = machine("memoria-sem-projects");
  m.perfis.forEach((profile) => rmSync(join(profile, "projects"), { recursive: true }));
  assert.deepEqual(run(m), []);
  assert.equal(existsSync(m.sharedMemory), false);
});

test("junction whose target is gone: recreates the destination folder silently", () => {
  const m = machine("memoria-alvo-sumiu");
  const memory = slug(m.perfis[0], "slug-produto", m.repositorio, { "a.md": "A" });
  run(m);
  rmSync(shared(m), { recursive: true });
  assert.deepEqual(run(m), []);
  assert.ok(existsSync(shared(m)));
  writeFileSync(join(memory, "novo.md"), "N");
  assert.ok(existsSync(join(shared(m), "novo.md")));
});

test("junction pointing somewhere else: one warning and nothing is touched", () => {
  const m = machine("memoria-alvo-outro");
  const other = join(m.raiz, "outro");
  mkdirSync(other);
  const memory = slug(m.perfis[0], "slug-produto", m.repositorio, null);
  symlinkSync(other, memory, "junction");
  const changes = run(m);
  assert.equal(changes.length, 1);
  assert.match(changes[0], /points to .*left alone/);
  assert.equal(existsSync(shared(m)), false);
});

test("a failure in one profile becomes a warning and the others carry on", () => {
  const m = machine("memoria-perfil-falha");
  rmSync(join(m.perfis[0], "projects"), { recursive: true });
  writeFileSync(join(m.perfis[0], "projects"), "não é pasta");
  const memory2 = slug(m.perfis[1], "slug-produto", m.repositorio, { "a.md": "A" });
  const changes = run(m);
  assert.ok(changes.some((f) => f.includes("failed in profile")));
  assert.ok(isLink(memory2));
});

test("a link entry inside memory/: a warning, and the data stays in the backup", () => {
  const m = machine("memoria-entrada-link");
  const memory = slug(m.perfis[0], "slug-produto", m.repositorio, { "a.md": "A" });
  symlinkSync(m.repositorio, join(memory, "atalho"), "junction");
  const changes = run(m);
  assert.ok(changes.some((f) => f.includes("neither a file nor a folder") && f.includes("atalho")));
  assert.equal(existsSync(join(shared(m), "atalho")), false);
  assert.equal(readFileSync(join(shared(m), "a.md"), "utf8"), "A");
  assert.ok(lstatSync(join(memory, "..", BACKUP, "atalho")).isSymbolicLink());
});

test("the junction fails after the folder left its place: the next run recovers without losing anything", () => {
  const m = machine("memoria-falha-no-meio");
  const memory = slug(m.perfis[0], "slug-produto", m.repositorio, { "a.md": "A" });
  const changes = run(m, { ligar: () => { throw new Error("disco cheio"); } });
  assert.ok(changes.some((f) => f.includes("failed") && f.includes("disco cheio")));
  assert.equal(existsSync(memory), false);
  assert.equal(readFileSync(join(memory, "..", BACKUP, "a.md"), "utf8"), "A");
  assert.equal(existsSync(join(m.sharedMemory, ".lock")), false, "the lock is released even on failure");

  assert.equal(run(m).length, 1);
  assert.ok(isLink(memory));
  assert.equal(readFileSync(join(shared(m), "a.md"), "utf8"), "A");
  assert.deepEqual(run(m), []);
});

test("Claude recreates memory/ in the middle of the swap: the next run merges both folders", () => {
  const m = machine("memoria-reaparece");
  const memory = slug(m.perfis[0], "slug-produto", m.repositorio, { "a.md": "A" });
  const linkAndReappear = () => {
    mkdirSync(memory);
    writeFileSync(join(memory, "durante.md"), "D");
    return "linked";
  };
  assert.ok(run(m, { ligar: linkAndReappear }).some((f) => f.includes("reappeared")));
  assert.equal(run(m, { agora: new Date("2026-01-02T03:04:06Z") }).length, 1);
  assert.ok(isLink(memory));
  assert.deepEqual(readdirSync(shared(m)).sort(), ["a.md", "durante.md"]);
});

test("lock taken: skips silently without touching anything; an orphaned lock is taken over", () => {
  const m = machine("memoria-trava");
  const memory = slug(m.perfis[0], "slug-produto", m.repositorio, { "a.md": "A" });
  const lock = join(m.sharedMemory, ".lock");
  mkdirSync(lock, { recursive: true });
  const inUse = { agora: new Date(Date.now() + 1000) };
  assert.deepEqual(run(m, inUse), []);
  assert.equal(isLink(memory), false);
  const old = new Date("2020-01-01T00:00:00Z");
  utimesSync(lock, old, old);
  assert.equal(run(m, inUse).length, 1);
  assert.ok(isLink(memory));
});

/** The `produto` repository with one commit and a worktree outside it (like the ones Orca makes); returns the path of the worktree. */
function withWorktree(m) {
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: m.repositorio, stdio: "ignore" });
  git("commit", "-q", "--allow-empty", "-m", "x");
  const worktree = join(m.raiz, "orca", "produto-wt");
  git("worktree", "add", "-q", worktree, "-b", "ramo");
  return worktree;
}

test("memory in the main's slug, without a transcript, and sessions in a worktree's slug: links by the worktree's key", () => {
  const m = machine("memoria-principal-por-worktree");
  const worktree = withWorktree(m);
  const memory = slug(m.perfis[0], pathSlug(m.repositorio), null, { "a.md": "A" });
  slug(m.perfis[1], pathSlug(worktree), worktree, null);
  const changes = run(m);
  assert.equal(changes.length, 1);
  assert.ok(isLink(memory));
  assert.equal(readFileSync(join(shared(m), "a.md"), "utf8"), "A");
  assert.deepEqual(run(m), []);
});

test("the main's slug is found without distinguishing uppercase from lowercase", () => {
  const m = machine("memoria-principal-caixa");
  const worktree = withWorktree(m);
  const memory = slug(m.perfis[0], pathSlug(m.repositorio).toUpperCase(), null, { "a.md": "A" });
  slug(m.perfis[0], pathSlug(worktree), worktree, null);
  run(m);
  assert.ok(isLink(memory));
});

test("a slug without a transcript that no worktree explains keeps the warning of memory outside the shared folder", () => {
  const m = machine("memoria-principal-desconhecido");
  slug(m.perfis[0], "slug-qualquer", null, { "a.md": "A" });
  assert.ok(run(m).some((f) => f.includes("stayed out of the shared folder")));
});
