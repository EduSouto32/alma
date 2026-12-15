// Deadline, interruption, unconfirmed death, a failing stash and an ignored file: with real git, hooks and child processes.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { after, test } from "node:test";
import { runGit } from "../worktrees/runGit.mjs";
import { PromotionFailure } from "./promotionFailure.mjs";
import { createPromotionScenario } from "./promotionForTest.mjs";
import { promoteExecution } from "./promoteExecution.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";
import { runOwnerGit } from "./runOwnerGit.mjs";
import { killTree } from "../adapters/shared/killTree.mjs";

const scenarios = [];
async function scenario(options) {
  const s = await createPromotionScenario(options);
  scenarios.push(s);
  return s;
}
after(() => Promise.all(scenarios.map((s) => s.clean())));

const head = (s) => s.git("rev-parse", "HEAD").then((out) => out.trim());
const status = (s) => s.git("status", "--porcelain", "--untracked-files=all");
const failure = (promise) => promise.then(() => null, (error) => error);
const HOOK_THAT_WARNS_AND_SLEEPS = ['echo alive > ../hook-started.txt', "sleep 60"];

async function waitForFile(file, ms = 15000) {
  for (let spent = 0; !existsSync(file); spent += 50) {
    if (spent > ms) throw new Error(`${file} did not appear`);
    await sleep(50);
  }
}

test("deadline exceeded with a hook whose child writes to the tree: kills everything, undoes, and nothing is written after the reset", async () => {
  const s = await scenario();
  await s.writeHook("pre-commit", ["( while true; do echo x >> touched.txt; sleep 0.05; done ) &", "sleep 60"]);
  const previous = await head(s);
  const error = await failure(promoteExecution(s.data({ commitTimeoutMs: 2000 })));
  assert.ok(error instanceof PromotionFailure, String(error));
  assert.match(error.message, /went past the deadline/);
  assert.equal(error.dirtyTree, false, error.message);
  assert.equal(await head(s), previous);
  assert.equal(existsSync(path.join(s.root, "integration.txt")), false, "the reset undid the read-tree");
  const size = (await stat(path.join(s.root, "touched.txt"))).size;
  await sleep(1000);
  assert.equal((await stat(path.join(s.root, "touched.txt"))).size, size, "the hook's child died: nothing writes after the reset");
  const record = await s.readStoredRecord();
  assert.equal(record.promotionInProgress, null);
  assert.equal(record.promotion, undefined);
});

test("interruption during the hook: kills the tree, saves the state in the stash, undoes and records 'interrupted'", async () => {
  const s = await scenario();
  await s.writeHook("pre-commit", HOOK_THAT_WARNS_AND_SLEEPS);
  const previous = await head(s);
  const control = new AbortController();
  const running = failure(promoteExecution(s.data({ signal: control.signal })));
  await waitForFile(path.join(path.dirname(s.root), "hook-started.txt"));
  control.abort();
  const error = await running;
  assert.ok(error instanceof PromotionFailure, String(error));
  assert.equal(error.interrupted, true);
  assert.match(error.stash, /^[0-9a-f]{40}$/);
  assert.equal(await head(s), previous);
  assert.equal(existsSync(path.join(s.root, "integration.txt")), false);
  const record = await s.readStoredRecord();
  assert.equal(record.lastPromotionFailure.reason, "interrupted");
  assert.equal(record.lastPromotionFailure.stash, error.stash);
  assert.equal(record.promotionInProgress, null);
});

test("interruption before the read-tree exits without touching the tree or leaving a mark", async () => {
  const s = await scenario();
  const control = new AbortController();
  control.abort();
  const previous = await head(s);
  const error = await failure(promoteExecution(s.data({ signal: control.signal })));
  assert.ok(error instanceof PromotionFailure);
  assert.equal(error.interrupted, true);
  assert.equal(error.dirtyTree, false);
  assert.equal(await head(s), previous);
  assert.equal(await status(s), "");
  const record = await s.readStoredRecord();
  assert.equal(record.promotionInProgress ?? null, null);
  assert.equal(record.lastPromotionFailure.reason, "interrupted");
});

test("unconfirmed death: runs no stash or reset, warns about the live hook, and the next run refuses without undoing anything", async () => {
  const s = await scenario();
  const previous = await head(s);
  const runGitWithoutConfirmedDeath = async () => ({ code: null, timedOut: true, aborted: false, confirmedDead: false });
  const error = await failure(promoteExecution(s.data({ runOwnerGit: runGitWithoutConfirmedDeath })));
  assert.ok(error instanceof PromotionFailure);
  assert.equal(error.dirtyTree, true);
  assert.match(error.message, /a live hook may be/);
  assert.match(error.message, /index\.lock/);
  assert.equal(error.stash, null);
  assert.equal(await s.git("stash", "list"), "", "no stash was created");
  assert.equal(existsSync(path.join(s.root, "integration.txt")), true, "the state stayed in the tree");
  assert.match(await status(s), /integration\.txt/);
  assert.equal(await head(s), previous);
  const record = await s.readStoredRecord();
  assert.equal(record.promotionInProgress.from, previous);
  assert.equal(record.promotionInProgress.branch, "main");

  const statusBefore = await status(s);
  const next = await failure(promoteExecution(s.data()));
  assert.ok(next instanceof PromotionRejection);
  assert.match(next.message, /may be from an interrupted promotion/);
  assert.match(next.message, new RegExp(previous));
  assert.equal(await status(s), statusBefore, "nothing was undone on its own");
  assert.equal(await s.git("stash", "list"), "");
});

test("the same refusal applies to a process killed without handling: a mark in the record and a dirty tree", async () => {
  const s = await scenario();
  const record = await s.readStoredRecord();
  await writeFile(path.join(s.executionFolder, "execution.json"), JSON.stringify({ ...record, promotionInProgress: { branch: "main", from: s.base, instant: "2026-01-01T00:00:00.000Z" } }));
  await writeFile(path.join(s.root, "a.txt"), "middle of a promotion\n");
  const error = await failure(promoteExecution(s.data()));
  assert.ok(error instanceof PromotionRejection);
  assert.match(error.message, /a\.txt/);
  assert.match(error.message, /interrupted promotion \(started at 2026-01-01/);
  assert.equal(await readFile(path.join(s.root, "a.txt"), "utf8"), "middle of a promotion\n");
});

test("a stash that fails prevents the reset: the state stays in the tree and the message says undoing failed", async () => {
  const s = await scenario();
  await s.writeHook("pre-commit", ["exit 1"]);
  const git = (args, options) => (args.includes("stash") && args.includes("create") ? Promise.reject(new Error("stash broke")) : runGit(args, options));
  const previous = await head(s);
  const error = await failure(promoteExecution(s.data({ git })));
  assert.ok(error instanceof PromotionFailure);
  assert.equal(error.dirtyTree, true);
  assert.match(error.message, /undoing failed \(stash broke\)/);
  assert.equal(existsSync(path.join(s.root, "integration.txt")), true, "without a stash there was no reset");
  assert.equal(await head(s), previous);
  assert.ok((await s.readStoredRecord()).promotionInProgress, "the mark stays, the tree is dirty");
});

test("the owner's edit to a tracked file during the hook goes to the stash", async () => {
  const s = await scenario();
  await s.writeHook("pre-commit", ['echo "edit by the owner" >> a.txt', "exit 1"]);
  const error = await failure(promoteExecution(s.data()));
  assert.ok(error instanceof PromotionFailure);
  assert.match(await s.git("show", `${error.stash}:a.txt`), /edit by the owner/);
  assert.equal(await status(s), "");
  assert.doesNotMatch(await readFile(path.join(s.root, "a.txt"), "utf8"), /edit by the owner/);
});

test("refuses a file ignored by .gitignore that the integration brings, without overwriting it", async () => {
  const s = await scenario();
  await s.commitOnMain({ ".gitignore": "integration.txt\n" });
  await writeFile(path.join(s.root, "integration.txt"), "secret local ignoredEntry\n");
  assert.equal(await status(s), "");
  const previous = await head(s);
  const error = await failure(promoteExecution(s.data()));
  assert.ok(error instanceof PromotionRejection, String(error));
  assert.match(error.message, /would overwrite[\s\S]*integration\.txt/);
  assert.equal(await readFile(path.join(s.root, "integration.txt"), "utf8"), "secret local ignoredEntry\n");
  assert.equal(await head(s), previous);
  assert.equal((await s.readStoredRecord()).promotionInProgress ?? null, null);
});

test("refuses an ignored file in place of a folder that the integration brings", async () => {
  const s = await scenario({ integrationFiles: { "folder/inside.txt": "x\n" } });
  await s.commitOnMain({ ".gitignore": "folder\n" });
  await writeFile(path.join(s.root, "folder"), "sou um file\n");
  const error = await failure(promoteExecution(s.data()));
  assert.ok(error instanceof PromotionRejection, String(error));
  assert.match(error.message, /\nfolder$/);
  assert.equal(await readFile(path.join(s.root, "folder"), "utf8"), "sou um file\n");
});

test("refuses an ignored folder in place of a file that the integration brings", async () => {
  const s = await scenario({ integrationFiles: { docs: "sou um file\n" } });
  await s.commitOnMain({ ".gitignore": "docs/\n" });
  await mkdir(path.join(s.root, "docs"));
  await writeFile(path.join(s.root, "docs", "mine.txt"), "mine\n");
  const error = await failure(promoteExecution(s.data()));
  assert.ok(error instanceof PromotionRejection, String(error));
  assert.match(error.message, /\ndocs$/);
  assert.equal(await readFile(path.join(s.root, "docs", "mine.txt"), "utf8"), "mine\n");
});

test("runOwnerGit: with an unconfirmed death, returns right away without waiting for git to exit", async () => {
  const s = await scenario();
  let killedForReal;
  const kill = (child) => { killedForReal = killTree(child); return Promise.resolve(false); };
  const started = Date.now();
  const result = await runOwnerGit(["-c", "alias.sleeps=!sleep 30", "sleeps"], { cwd: s.root, log: path.join(s.executionFolder, "x.log"), timeoutMs: 300, killProcess: kill });
  assert.equal(result.confirmedDead, false);
  assert.equal(result.timedOut, true);
  assert.ok(Date.now() - started < 5000);
  await killedForReal;
});

test("runOwnerGit: aborting the signal kills the tree and returns aborted with the death confirmed", async () => {
  const s = await scenario();
  const control = new AbortController();
  setTimeout(() => control.abort(), 400);
  const result = await runOwnerGit(["-c", "alias.sleeps=!sleep 30", "sleeps"], { cwd: s.root, log: path.join(s.executionFolder, "y.log"), signal: control.signal });
  assert.equal(result.aborted, true);
  assert.equal(result.confirmedDead, true);
  assert.notEqual(result.code, 0);
});
