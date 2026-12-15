import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { ExecutionError } from "../execution/executionError.mjs";
import { LOCK_FILE } from "../execution/lockExecution.mjs";
import { PromotionFailure } from "./promotionFailure.mjs";
import { CHECK_BOTH_AGREE, CHECK_RED, createPromotionScenario, saveRecord } from "./promotionForTest.mjs";
import { promoteExecution } from "./promoteExecution.mjs";
import { PromotionRejection } from "./promotionRejection.mjs";

const scenarios = [];
async function scenario(options) {
  const s = await createPromotionScenario(options);
  scenarios.push(s);
  return s;
}
after(() => Promise.all(scenarios.map((s) => s.clean())));

const head = (s) => s.git("rev-parse", "HEAD").then((out) => out.trim());
const status = (s) => s.git("status", "--porcelain", "--untracked-files=all");

/** Nothing was touched: HEAD equal, clean tree, no promotion in the record, no lock. */
async function assertUntouched(s, headBefore) {
  assert.equal(await head(s), headBefore);
  assert.equal(await status(s), "");
  assert.equal((await s.readStoredRecord()).promotion, undefined);
  assert.equal(existsSync(path.join(s.executionFolder, LOCK_FILE)), false);
}

async function refuse(s, pattern, extra = {}) {
  const previous = await head(s);
  await assert.rejects(promoteExecution(s.data(extra)), (error) => {
    assert.ok(error instanceof PromotionRejection, `${error.name}: ${error.message}`);
    assert.match(error.message, pattern);
    return true;
  });
  assert.equal(await head(s), previous);
  assert.equal(existsSync(path.join(s.executionFolder, LOCK_FILE)), false);
}

test("promotes in a single commit, with the integration tree, the owner's identity, and without running the check the final already proved", async () => {
  const s = await scenario({ record: { check: CHECK_RED } });
  const previous = await head(s);
  const warnings = [];
  const result = await promoteExecution(s.data({ warn: (line) => warnings.push(line), now: () => new Date("2026-02-03T04:05:06.000Z") }));
  assert.equal(result.result, "promoted");
  assert.equal(result.from, previous);
  assert.equal(result.sha, await head(s));
  assert.equal((await s.git("rev-parse", "HEAD^")).trim(), previous);
  assert.equal((await s.git("rev-list", "--count", `${previous}..HEAD`)).trim(), "1");
  assert.equal((await s.git("rev-parse", "HEAD^{tree}")).trim(), (await s.git("rev-parse", `${s.integrationSha}^{tree}`)).trim());
  assert.equal((await s.git("log", "-1", "--format=%an")).trim(), "Test");
  const message = await s.git("log", "-1", "--format=%B");
  assert.match(message, /^Deliver what the plan asks for\./);
  assert.match(message, /- one \(mechanical\)\n- other \(front\)/);
  assert.equal((await readFile(path.join(s.root, "integration.txt"), "utf8")).replace(/\r\n/g, "\n"), "do plan\n");
  assert.equal(await status(s), "");
  assert.match(warnings.join("\n"), /already proved/);
  assert.equal(existsSync(path.join(s.executionFolder, "logs", "check-promotion.log")), false);

  const record = await s.readStoredRecord();
  assert.deepEqual(record.promotion, { branch: "main", from: previous, sha: result.sha, instant: "2026-02-03T04:05:06.000Z", note: null });
  assert.equal(record.promotionInProgress, null, "the promotion-in-progress mark is cleared at the end");
  assert.equal((await s.git("branch", "--list", s.integrationBranch)).trim() !== "", true, "the integration is not deleted");
  assert.equal(existsSync(path.join(s.executionFolder, LOCK_FILE)), false);
});

test("uses the owner's environment-variable identity in the commit", async () => {
  const s = await scenario();
  const saved = { n: process.env.GIT_AUTHOR_NAME, e: process.env.GIT_AUTHOR_EMAIL };
  process.env.GIT_AUTHOR_NAME = "Owner do Env";
  process.env.GIT_AUTHOR_EMAIL = "owner@env.example";
  try {
    await promoteExecution(s.data());
  } finally {
    for (const [name, value] of [["GIT_AUTHOR_NAME", saved.n], ["GIT_AUTHOR_EMAIL", saved.e]]) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
  assert.equal((await s.git("log", "-1", "--format=%an <%ae>")).trim(), "Owner do Env <owner@env.example>");
});

test("uses the owner's message when given, and refuses an empty message", async () => {
  const s = await scenario();
  const previous = await head(s);
  await refuse(s, /message is empty/, { message: "  \n" });
  assert.equal(await status(s), "");
  await promoteExecution(s.data({ message: "My message\n\nbody" }));
  assert.equal((await s.git("log", "-1", "--format=%B")).trim(), "My message\n\nbody");
  assert.notEqual(await head(s), previous);
});

test("when the branch moved, runs the check on the candidate, promotes the merged tree and removes the check's worktree", async () => {
  const s = await scenario({ record: { check: CHECK_BOTH_AGREE } });
  await s.commitOnMain({ "after.txt": "after\n" });
  const previous = await head(s);
  const result = await promoteExecution(s.data());
  assert.equal(result.result, "promoted");
  assert.equal((await s.git("rev-parse", "HEAD^")).trim(), previous);
  assert.equal(existsSync(path.join(s.root, "integration.txt")) && existsSync(path.join(s.root, "after.txt")), true);
  assert.equal(result.note, null);
  assert.match(await readFile(path.join(s.executionFolder, "logs", "check-promotion.log"), "utf8"), /^\$ node/);
  assert.equal((await s.git("worktree", "list", "--porcelain")).split("worktree ").length - 1, 1, "only the owner's worktree remains");
  assert.equal((await s.git("branch", "--list", "soul-agents/exec-1/check-promotion*")).trim(), "");
  assert.equal(await status(s), "");
});

test("red check on the candidate does not promote, keeps the check's worktree and the owner's tree intact", async () => {
  const s = await scenario({ record: { check: CHECK_RED } });
  await s.commitOnMain({ "after.txt": "after\n" });
  const previous = await head(s);
  await assert.rejects(promoteExecution(s.data()), (error) => {
    assert.ok(error instanceof PromotionFailure);
    assert.match(error.message, /code 1/);
    const folder = /check worktree kept in (.+)$/.exec(error.message)?.[1];
    assert.ok(folder && existsSync(folder), "the check's worktree stays");
    return true;
  });
  await assertUntouched(s, previous);
  assert.ok((await s.readStoredRecord()).lastPromotionFailure.reason.includes("code 1"));
});

test("refuses an execution that is not finished", async () => {
  const s = await scenario({ record: { status: "incomplete" } });
  await refuse(s, /is not finished \(status: incomplete\)/);
  assert.equal(await status(s), "");
});

test("refuses when the integration moved after the record", async () => {
  const s = await scenario();
  const record = await s.readStoredRecord();
  await saveRecord(s.executionFolder, { ...record, integration: { ...record.integration, sha: s.base } });
  await refuse(s, /moved after the execution/);
});

test("refuses an execution already promoted and does not make a second commit", async () => {
  const s = await scenario();
  await promoteExecution(s.data());
  const later = await head(s);
  await refuse(s, /was already promoted to main/);
  assert.equal(await head(s), later);
});

test("refuses a detached HEAD", async () => {
  const s = await scenario();
  await s.git("checkout", "-q", "--detach");
  await refuse(s, /detached/);
});

test("refuses when HEAD is on another branch", async () => {
  const s = await scenario();
  await s.git("checkout", "-q", "-b", "other");
  await refuse(s, /is on other, not on main/);
});

test("refuses a change to a tracked file and an untracked file, without touching them", async () => {
  const s = await scenario();
  await writeFile(path.join(s.root, "a.txt"), "touched\n");
  await refuse(s, /changes or untracked files[\s\S]*a\.txt/);
  assert.equal(await readFile(path.join(s.root, "a.txt"), "utf8"), "touched\n");
  await s.git("checkout", "--", "a.txt");
  await writeFile(path.join(s.root, "new.txt"), "new\n");
  await refuse(s, /untracked files[\s\S]*new\.txt/);
  assert.equal(await readFile(path.join(s.root, "new.txt"), "utf8"), "new\n");
});

test("refuses an untracked file that the integration would overwrite", async () => {
  const s = await scenario();
  await writeFile(path.join(s.root, "integration.txt"), "mine\n");
  await refuse(s, /untracked files[\s\S]*integration\.txt/);
  assert.equal(await readFile(path.join(s.root, "integration.txt"), "utf8"), "mine\n");
});

for (const [name, prepare, pattern] of [
  ["merge", async (s) => writeFile(path.join(s.root, ".git", "MERGE_HEAD"), `${s.base}\n`), /a merge/],
  ["rebase", async (s) => mkdir(path.join(s.root, ".git", "rebase-merge")), /a rebase/],
  ["cherry-pick", async (s) => writeFile(path.join(s.root, ".git", "CHERRY_PICK_HEAD"), `${s.base}\n`), /a cherry-pick/],
]) {
  test(`refuses with ${name} in progress`, async () => {
    const s = await scenario();
    await prepare(s);
    await refuse(s, pattern);
  });
}

test("a conflict with the branch refuses listing the files and touches nothing", async () => {
  const s = await scenario();
  await s.git("checkout", "-q", s.integrationBranch);
  await s.commitOnMain({ "a.txt": "from the integration\n" }, "integration changes a");
  await s.git("checkout", "-q", "main");
  const record = await s.readStoredRecord();
  await saveRecord(s.executionFolder, { ...record, integration: { ...record.integration, sha: (await s.git("rev-parse", s.integrationBranch)).trim() } });
  await s.commitOnMain({ "a.txt": "from main\n" }, "main changes a");
  await refuse(s, /conflicts with main in: a\.txt/);
  assert.equal(await readFile(path.join(s.root, "a.txt"), "utf8"), "from main\n");
  assert.equal(await status(s), "");
});

test("nothing to promote when the branch already has the integration: does not commit and records that the branch already had the content", async () => {
  const s = await scenario();
  await s.git("merge", "-q", "--ff-only", s.integrationBranch);
  const previous = await head(s);
  assert.deepEqual(await promoteExecution(s.data({ now: () => new Date("2026-03-04T05:06:07.000Z") })), { result: "nothing-to-promote" });
  assert.equal(await head(s), previous);
  assert.deepEqual((await s.readStoredRecord()).promotion, { branch: "main", from: previous, sha: previous, instant: "2026-03-04T05:06:07.000Z", note: "the branch already had this content" });
});

test("commit made and record not written: running again records the promotion with the HEAD's sha", async () => {
  const s = await scenario();
  const { sha } = await promoteExecution(s.data());
  const { promotion, promotionInProgress, ...withoutPromotion } = await s.readStoredRecord();
  await saveRecord(s.executionFolder, withoutPromotion);
  assert.deepEqual(await promoteExecution(s.data()), { result: "nothing-to-promote" });
  const recorded = (await s.readStoredRecord()).promotion;
  assert.equal(recorded.sha, sha);
  assert.equal(recorded.note, "the branch already had this content");
});

test("hook that refuses: saves the state in a stash, goes back to HEAD and notes the stash in the record", async () => {
  const s = await scenario();
  await s.writeHook("pre-commit", ['echo "hook: not allowed" >&2', "exit 1"]);
  const previous = await head(s);
  const error = await promoteExecution(s.data()).then(() => null, (e) => e);
  assert.ok(error instanceof PromotionFailure, String(error));
  assert.match(error.message, /finished with code 1/);
  assert.match(error.stash, /^[0-9a-f]{40}$/);
  await assertUntouched(s, previous);
  assert.equal((await s.git("cat-file", "-t", error.stash)).trim(), "commit");
  assert.equal((await s.git("show", `${error.stash}:integration.txt`)), "do plan\n");
  assert.match(await s.git("stash", "list"), /soul-agents: state before undoing the promotion of exec-1/);
  assert.equal(existsSync(path.join(s.root, "integration.txt")), false);
  assert.match(await readFile(path.join(s.executionFolder, "logs", "promotion-commit.log"), "utf8"), /hook: not allowed/);
  const record = await s.readStoredRecord();
  assert.equal(record.lastPromotionFailure.stash, error.stash);
  assert.equal(record.promotion, undefined);
  assert.equal((await s.git("branch", "--list", s.integrationBranch)).trim() !== "", true);
});

test("hook that changes the tree: promotes and warns which files the check did not cover", async () => {
  const s = await scenario();
  await s.writeHook("pre-commit", ['echo "formatted" >> a.txt', "git add a.txt"]);
  const result = await promoteExecution(s.data());
  assert.equal(result.result, "promoted");
  assert.match(result.note, /the check did not cover it: a\.txt/);
  assert.equal((await s.readStoredRecord()).promotion.note, result.note);
  assert.match(await readFile(path.join(s.root, "a.txt"), "utf8"), /formatted/);
});

test("hook that changes a file without adding it to the commit: warns about the loose change", async () => {
  const s = await scenario();
  await s.writeHook("pre-commit", ['echo "loose" >> a.txt']);
  const result = await promoteExecution(s.data());
  assert.match(result.note, /outside the commit:\n M a\.txt/);
});

test("hook that creates a file and refuses: the reset takes what was tracked and the warning lists what was left over", async () => {
  const s = await scenario();
  await s.writeHook("pre-commit", ['echo "x" > hook-junk.txt', "exit 1"]);
  const error = await promoteExecution(s.data()).then(() => null, (e) => e);
  assert.ok(error instanceof PromotionFailure);
  assert.match(error.message, /files the hook created were left over:\n\?\? hook-junk\.txt/);
  assert.equal(existsSync(path.join(s.root, "integration.txt")), false);
});

test("a nonexistent execution is refused without creating the folder", async () => {
  const s = await scenario();
  await assert.rejects(promoteExecution(s.data({ execution: "does-not-exist" })), (error) => error instanceof ExecutionError && /does not exist/.test(error.message));
  assert.equal(existsSync(path.join(s.executionsFolder, "does-not-exist")), false);
});

test("another live process's lock refuses before reading the record", async () => {
  const s = await scenario();
  await writeFile(path.join(s.executionFolder, "execution.json"), "{ broken");
  await writeFile(path.join(s.executionFolder, LOCK_FILE), JSON.stringify({ pid: process.pid, instant: "2026-01-01T00:00:00.000Z", token: "of-other" }));
  await assert.rejects(promoteExecution(s.data()), (error) => error instanceof ExecutionError && /is already running/.test(error.message));
  assert.equal(JSON.parse(await readFile(path.join(s.executionFolder, LOCK_FILE), "utf8")).token, "of-other", "the foreign lock stays");
});

test("the lock is released after a refusal and after a failure", async () => {
  const s = await scenario({ record: { status: "incomplete" } });
  await refuse(s, /is not finished/);
  assert.deepEqual((await readdir(s.executionFolder)).filter((name) => name.startsWith("execution.lock")), []);
});
