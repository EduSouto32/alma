import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { createWorktree } from "../worktrees/createWorktree.mjs";
import { runGit } from "../worktrees/runGit.mjs";
import { rendezvousOf } from "./rendezvousForTest.mjs";
import { ExecutionError } from "./executionError.mjs";
import { runPlan } from "./runPlan.mjs";
import { writeRecord } from "./writeRecord.mjs";
import { runCheck as realCheck } from "./runCheck.mjs";
import { createFakeAdapter, createFakeReviewer, createRepositoryWithCheck, writerPart, readerPart, testPlan, verdict } from "./executionForTest.mjs";
import { readRecord } from "./readRecord.mjs";

const repos = [];
after(() => Promise.all(repos.map((repo) => repo.clean())));

async function run(parts, { script, quota = "normal", onCreateRepository, ...options } = {}) {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  onCreateRepository?.(repo);
  const fake = createFakeAdapter(script);
  const mainBefore = (await runGit(["rev-parse", "main"], { cwd: repo.root })).trim();
  const result = await runPlan({
    plan: testPlan(parts),
    repoRoot: repo.root,
    tempFolder: repo.tempFolder,
    executionsFolder: repo.executionsFolder,
    adapters: { gemini: fake.adapter, implementer: fake.adapter },
    base: "main",
    readQuota: async () => quota,
    reviewer: createFakeReviewer().reviewer,
    ...options,
  });
  const record = await readRecord(result.executionFolder);
  const states = Object.fromEntries(record.parts.map((part) => [part.id, part.state]));
  const filesInIntegration = (await runGit(["ls-tree", "-r", "--name-only", result.integrationBranch], { cwd: repo.root })).split("\n");
  const mainAfter = (await runGit(["rev-parse", "main"], { cwd: repo.root })).trim();
  return { repo, fake, result, record, states, filesInIntegration, mainIntact: mainBefore === mainAfter };
}

test("two waves: merges the parts into the integration, runs the final check and leaves main intact", async () => {
  const { result, states, filesInIntegration, record, mainIntact, repo } = await run(
    [writerPart("a"), writerPart("b", { dependsOn: ["a"] })],
    { script: { a: { files: { "a/x.txt": "1" } }, b: { files: { "b/y.txt": "2" } } } },
  );
  assert.equal(result.code, 0);
  assert.equal(result.status, "completed");
  assert.deepEqual(states, { a: "done", b: "done" });
  assert.ok(filesInIntegration.includes("a/x.txt") && filesInIntegration.includes("b/y.txt"));
  assert.equal(record.finalCheck.green, true);
  assert.equal(record.integration.branch, result.integrationBranch);
  assert.equal(mainIntact, true);
  assert.equal(existsSync(path.join(path.dirname(repo.root), "repo.worktrees", result.id, "a")), false, "the worktree of a ready part is removed");
});

test("respects the maximum of parts running at the same time", async () => {
  const parts = Array.from({ length: 6 }, (_, i) => readerPart(`p${i}`));
  const meeting = rendezvousOf(3);
  const script = Object.fromEntries(parts.map((part) => [part.id, { onRun: meeting }]));
  const { fake, result } = await run(parts, { script, maxConcurrent: 3 });
  assert.equal(result.code, 0);
  assert.equal(fake.state.maxConcurrent, 3);
});

test("without an explicit limit, runs up to 8 at the same time", async () => {
  const parts = Array.from({ length: 10 }, (_, i) => readerPart(`p${i}`));
  const meeting = rendezvousOf(8);
  const script = Object.fromEntries(parts.map((part) => [part.id, { onRun: meeting }]));
  const { fake } = await run(parts, { script });
  assert.equal(fake.state.maxConcurrent, 8);
});

test("a part that touches files out of scope fails, does not enter the integration and keeps its worktree", async () => {
  const { states, result, filesInIntegration, record, repo } = await run(
    [writerPart("a")],
    { script: { a: { files: { "a/x.txt": "1", "outside.txt": "2" } } } },
  );
  assert.equal(result.code, 1);
  assert.equal(states.a, "failed");
  assert.match(record.parts[0].summary, /outside\.txt/);
  assert.equal(filesInIntegration.includes("a/x.txt"), false);
  assert.equal(existsSync(path.join(path.dirname(repo.root), "repo.worktrees", result.id, "a")), true);
});

test("red check in the part's worktree: fails, with the check's log", async () => {
  const { states, record, filesInIntegration } = await run(
    [writerPart("a", { files: ["FAILURE.txt"] })],
    { script: { a: { files: { "FAILURE.txt": "x" } } } },
  );
  assert.equal(states.a, "failed");
  assert.match(record.parts[0].summary, /the check exited with code 1/);
  assert.match(await readFile(record.parts[0].log, "utf8"), /node verify\.mjs/);
  assert.equal(filesInIntegration.includes("FAILURE.txt"), false);
});

test("a part with review waits for review, with its branch kept, and the dependent one is blocked", async () => {
  const { states, result, repo, filesInIntegration } = await run(
    [writerPart("a", { review: true }), writerPart("b", { dependsOn: ["a"] })],
    { script: { a: { files: { "a/x.txt": "1" } } } },
  );
  assert.deepEqual(states, { a: "awaiting-review", b: "blocked" });
  assert.equal(result.code, 1);
  assert.equal(filesInIntegration.includes("a/x.txt"), false);
  const branches = await runGit(["branch", "--list", `soul-agents/${result.id}/a`], { cwd: repo.root });
  assert.notEqual(branches.trim(), "");
});

test("the agent's BLOCKED status blocks the part and, in cascade, the ones depending on it", async () => {
  const { states, record } = await run(
    [writerPart("a"), writerPart("b", { dependsOn: ["a"] }), writerPart("c", { dependsOn: ["b"] })],
    { script: { a: { status: "NEEDS_CONTEXT" } } },
  );
  assert.deepEqual(states, { a: "blocked", b: "blocked", c: "blocked" });
  assert.match(record.parts[0].summary, /NEEDS_CONTEXT/);
  assert.match(record.parts[1].summary, /"a" \(blocked\)/);
});

test("an adapter error fails the part and the execution goes on with the independent ones", async () => {
  const { states, result } = await run(
    [writerPart("a"), writerPart("b")],
    { script: { a: { throws: "agy broke" }, b: { files: { "b/y.txt": "2" } } } },
  );
  assert.deepEqual(states, { a: "failed", b: "done" });
  assert.equal(result.code, 1);
});

test("a read-only part that changed a file fails", async () => {
  const { states } = await run([readerPart("a")], { script: { a: { unrequested: ["x.js"] } } });
  assert.equal(states.a, "failed");
});

/** One fake adapter per executor, to know who ran each part. */
function oneAdapterPerExecutor(script) {
  const fakes = Object.fromEntries(["gemini", "opencode", "implementer"].map((executor) => [executor, createFakeAdapter(script)]));
  const perExecutor = (read) => Object.fromEntries(Object.entries(fakes).map(([executor, fake]) => [executor, read(fake)]));
  return {
    adapters: perExecutor((fake) => fake.adapter),
    calls: () => perExecutor((fake) => [...fake.state.calls].sort()),
  };
}

const whoRan = (record) => record.parts.map((part) => [part.id, part.executor, part.switchReason]);
const explorations = () => [readerPart("a"), readerPart("b"), readerPart("c")];

test("explore is split between gemini and opencode, without counting as a switch", async () => {
  const { adapters, calls } = oneAdapterPerExecutor();
  const notices = [];
  const { result, record } = await run(explorations(), { adapters, warn: (line) => notices.push(line) });
  assert.equal(result.code, 0);
  assert.deepEqual(calls(), { gemini: ["a", "c"], opencode: ["b"], implementer: [] });
  assert.deepEqual(whoRan(record), [["a", "gemini", null], ["b", "opencode", null], ["c", "gemini", null]]);
  assert.ok(notices.includes("b: running"), notices.join("\n"));
});

test("Gemini at the limit: explore goes to opencode, with the record and the switch notice", async () => {
  const { adapters, calls } = oneAdapterPerExecutor();
  const notices = [];
  const { result, record } = await run(explorations(), { adapters, quota: "gemini-at-limit", warn: (line) => notices.push(line) });
  assert.equal(result.code, 0);
  assert.deepEqual(calls(), { gemini: [], opencode: ["a", "b", "c"], implementer: [] });
  const switchReason = "Gemini at the quota limit";
  assert.deepEqual(whoRan(record), [["a", "opencode", switchReason], ["b", "opencode", null], ["c", "opencode", switchReason]]);
  assert.ok(notices.includes(`a: running with opencode (${switchReason})`), notices.join("\n"));
  assert.ok(notices.includes("b: running"), "whoever already was with opencode did not switch");
});

test("Gemini at the limit: the writing part goes to implementer, and Claude's part in the same wave runs", async () => {
  const { adapters, calls } = oneAdapterPerExecutor({ a: { files: { "a/x.txt": "1" } } });
  const notices = [];
  const { record, states, filesInIntegration } = await run(
    [writerPart("a"), writerPart("b", { role: "rule", review: true, files: ["b/"] })],
    { adapters, quota: "gemini-at-limit", warn: (line) => notices.push(line) },
  );
  assert.deepEqual(calls(), { gemini: [], opencode: [], implementer: ["a", "b"] });
  assert.deepEqual(states, { a: "done", b: "awaiting-review" });
  assert.ok(filesInIntegration.includes("a/x.txt"));
  assert.deepEqual(whoRan(record), [["a", "implementer", "Gemini at the quota limit"], ["b", "implementer", null]]);
  assert.ok(notices.includes("a: running with implementer (Gemini at the quota limit)"), notices.join("\n"));
});

test("the fix requested by the reviewer uses the same executor as the attempt", async () => {
  const { adapters, calls } = oneAdapterPerExecutor({ a: { files: { "a/x.txt": "1" }, fix: { files: { "a/y.txt": "2" } } } });
  const finding = { file: "a/x.txt", line: 1, defect: "does not validate", fix: "validate", blocks: true };
  const { states } = await run([writerPart("a", { review: true })], {
    adapters, quota: "gemini-at-limit", reviewer: createFakeReviewer([verdict("FAILED", [finding]), verdict("PASSED")]).reviewer,
  });
  assert.equal(states.a, "done");
  assert.deepEqual(calls(), { gemini: [], opencode: [], implementer: ["a", "a"] });
});

test("Claude at the limit: the rule part waits with the reason and the rest runs", async () => {
  const { adapters, calls } = oneAdapterPerExecutor();
  const notices = [];
  const { result, record, states } = await run(
    [readerPart("a"), writerPart("b", { role: "rule", review: true, files: ["b/"] })],
    { adapters, quota: "claude-at-limit", warn: (line) => notices.push(line) },
  );
  assert.equal(result.code, 3);
  assert.equal(result.status, "stopped-by-quota");
  assert.deepEqual(states, { a: "done", b: "pending" });
  assert.deepEqual(calls(), { gemini: ["a"], opencode: [], implementer: [] });
  assert.equal(partOf(record, "b").summary, "Claude at the quota limit, and the part requires review");
  assert.ok(notices.some((line) => /b \(Claude at the quota limit, and the part requires review\)/.test(line)), notices.join("\n"));
});

test("both at the limit: nothing runs, not even what would go to opencode, and nothing switches", async () => {
  const { adapters, calls } = oneAdapterPerExecutor();
  const { result, record } = await run([readerPart("a"), readerPart("b"), writerPart("c")], { adapters, quota: "both-at-limit" });
  assert.equal(result.code, 3);
  assert.deepEqual(calls(), { gemini: [], opencode: [], implementer: [] });
  for (const part of record.parts) {
    assert.deepEqual(
      [part.state, part.summary, part.executor, part.switchReason, part.attempts],
      ["pending", "Claude and Gemini are at the quota limit", null, null, 0],
    );
  }
});

test("--ignore-limit splits as always, without switching or reading the quota", async () => {
  const { adapters, calls } = oneAdapterPerExecutor();
  const { result, record } = await run([readerPart("a"), readerPart("b"), writerPart("c")], {
    adapters, ignoreLimit: true, readQuota: async () => assert.fail("should not read the quota"),
  });
  assert.equal(result.code, 0);
  assert.deepEqual(calls(), { gemini: ["a", "c"], opencode: ["b"], implementer: [] });
  assert.deepEqual(whoRan(record), [["a", "gemini", null], ["b", "opencode", null], ["c", "gemini", null]]);
});

test("only Claude at the limit does not hold a Gemini part without review", async () => {
  const { result } = await run([readerPart("a")], { quota: "claude-at-limit" });
  assert.equal(result.code, 0);
});

test("Claude at the limit holds the Gemini part with review: true", async () => {
  const { result, states, fake } = await run([writerPart("a", { review: true })], { quota: "claude-at-limit" });
  assert.equal(result.code, 3);
  assert.equal(states.a, "pending");
  assert.deepEqual(fake.state.calls, []);
});

test("without the reserve's adapter, the Gemini part waits and Claude's part in the same wave runs", async () => {
  const { result, states } = await run(
    [readerPart("a"), writerPart("b", { role: "rule", review: true, files: ["b/"] })],
    { quota: "gemini-at-limit" },
  );
  assert.equal(states.a, "pending");
  assert.equal(states.b, "awaiting-review");
  assert.equal(result.code, 1, "Claude's part awaits review: incomplete outweighs stopped-by-quota");
});

test("whoever depends on a part pending by quota also stays pending, and whoever does not goes on in the next waves", async () => {
  const { result, states } = await run(
    [readerPart("a"), readerPart("b", { dependsOn: ["a"] }), writerPart("c", { role: "rule", review: true, files: ["c/"] }), readerPart("d", { dependsOn: ["c"] })],
    { quota: "gemini-at-limit" },
  );
  assert.equal(result.code, 1);
  assert.equal(states.a, "pending");
  assert.equal(states.b, "pending");
  assert.equal(states.c, "awaiting-review");
  assert.equal(states.d, "blocked");
});

test("a failure in one part and another stopped by quota: incomplete, code 1", async () => {
  const { result, states } = await run(
    [readerPart("a"), writerPart("b", { role: "rule", review: true, files: ["b/"] })],
    { quota: "claude-at-limit", script: { a: { unrequested: ["x.js"] } } },
  );
  assert.equal(states.a, "failed");
  assert.equal(states.b, "pending");
  assert.equal(result.status, "incomplete");
  assert.equal(result.code, 1);
});

test("dependency on one that failed and one pending by quota: blocked, not pending", async () => {
  const { states } = await run(
    [readerPart("a"), writerPart("b", { role: "rule", review: true, files: ["b/"] }), readerPart("c", { dependsOn: ["a", "b"] })],
    { quota: "claude-at-limit", script: { a: { unrequested: ["x.js"] } } },
  );
  assert.equal(states.c, "blocked");
});

test("--ignore-limit goes on with Gemini at the limit and is recorded in the record", async () => {
  const { result, record } = await run([readerPart("a")], { quota: "both-at-limit", ignoreLimit: true });
  assert.equal(result.code, 0);
  assert.equal(record.ignoreLimit, true);
});

test("the quota is read before each wave: stops at the second if Gemini reached the limit", async () => {
  const decisions = ["normal", "gemini-at-limit"];
  const { result, states } = await run(
    [readerPart("a"), readerPart("b", { dependsOn: ["a"] })],
    { readQuota: async () => decisions.shift() },
  );
  assert.equal(result.code, 3);
  assert.deepEqual(states, { a: "done", b: "pending" });
});

test("refuses a plan with a part whose executor has no adapter, before creating anything", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  await assert.rejects(
    runPlan({
      plan: testPlan([{ ...writerPart("a"), role: "rule", review: true }]),
      repoRoot: repo.root,
      tempFolder: repo.tempFolder,
      executionsFolder: repo.executionsFolder,
      adapters: { gemini: async () => assert.fail("should not run") },
      base: "main",
    }),
    (error) => error instanceof ExecutionError && /implementer/.test(error.message),
  );
  assert.equal(existsSync(repo.executionsFolder), false);
  assert.equal((await runGit(["branch", "--list", "soul-agents/*"], { cwd: repo.root })).trim(), "");
});

test("refuses an invalid plan", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  await assert.rejects(
    runPlan({
      plan: { format: 1 }, repoRoot: repo.root, tempFolder: repo.tempFolder,
      executionsFolder: repo.executionsFolder, adapters: { gemini: async () => {} },
    }),
    /invalid plan/,
  );
});

const partOf = (record, id) => record.parts.find((part) => part.id === id);

test("the part's commit has a short subject and the task in the body", async () => {
  const { repo, result } = await run([writerPart("a", { task: "Build the screen.\nWith details." })], { script: { a: { files: { "a/x.txt": "1" } } } });
  const message = await runGit(["log", "-1", "--format=%B", `${result.integrationBranch}^2`], { cwd: repo.root });
  assert.equal(message.split("\n")[0], "part a");
  assert.match(message, /Build the screen\.\nWith details\./);
});

test("red final check (parts pass alone, not together): incomplete, code 1, the check's worktree kept", async () => {
  const { result, record, states, repo } = await run(
    [writerPart("a", { files: ["F1.txt"] }), writerPart("b", { files: ["F2.txt"] })],
    { script: { a: { files: { "F1.txt": "1" } }, b: { files: { "F2.txt": "2" } } } },
  );
  assert.deepEqual(states, { a: "done", b: "done" });
  assert.equal(result.code, 1);
  assert.equal(result.status, "incomplete");
  assert.equal(record.finalCheck.green, false);
  assert.match(record.finalCheck.reason, /the check exited with code 1/);
  assert.ok(result.notes.some((note) => /^final check: worktree of the final check kept at /.test(note)));
  assert.equal(existsSync(path.join(path.dirname(repo.root), "repo.worktrees", result.id, "check-final")), true);
});

test("a check that leaves a new file in the worktree: the worktree stays and the list of leftovers goes to the summary, the notes and the record", async () => {
  const { result, record, states } = await run(
    [writerPart("a", { files: ["DIRTY.txt"] })],
    { script: { a: { files: { "DIRTY.txt": "x" } } } },
  );
  assert.equal(states.a, "done");
  assert.equal(result.code, 0);
  assert.match(partOf(record, "a").summary, /worktree kept for inspection[\s\S]*junk\.tmp/);
  assert.ok(result.notes.some((note) => note.startsWith("a: ") && note.includes("junk.tmp")));
  assert.ok(result.notes.some((note) => note.startsWith("final check: ") && note.includes("junk.tmp")));
  assert.deepEqual(record.notes, result.notes);
});

test("merge conflict: the part fails with the conflict, the branch and the worktree stay, and the other goes on", async () => {
  let testRepo;
  const conflict = async () => {
    const root = testRepo.root;
    const git = (...args) => runGit(args, { cwd: root });
    const branch = (await git("branch", "--list", "soul-agents/*/_integration", "--format=%(refname:short)")).trim();
    const folder = path.join(path.dirname(root), "conflict");
    await git("worktree", "add", folder, branch);
    const inFolder = (...args) => runGit(["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: folder });
    await mkdir(path.join(folder, "b"), { recursive: true });
    await writeFile(path.join(folder, "b", "y.txt"), "from outside\n");
    await inFolder("add", ".");
    await inFolder("commit", "-m", "change from outside");
    await git("worktree", "remove", folder);
  };
  const { states, record, result } = await run(
    [writerPart("a"), writerPart("b")],
    {
      script: { a: { files: { "a/x.txt": "1" } }, b: { files: { "b/y.txt": "mine\n" }, onRun: conflict } },
      onCreateRepository: (repo) => { testRepo = repo; },
    },
  );
  assert.deepEqual(states, { a: "done", b: "failed" });
  assert.match(partOf(record, "b").summary, /MergeConflictError: .*conflicts with .*b\/y\.txt/);
  assert.equal(result.code, 1);
});

test("failure to write the outcome: the part becomes failed, the ones running finish, no new one starts and the record closes with code 1", async () => {
  const write = async (folder, record) => {
    if (record.parts.find((part) => part.id === "a").state === "done") throw new Error("disco full");
    return writeRecord(folder, record);
  };
  const { result, record, states, fake } = await run(
    [readerPart("a"), readerPart("b", { }), readerPart("c", { dependsOn: ["a"] })],
    { script: { b: { wait: 400 } }, write },
  );
  assert.equal(result.code, 1);
  assert.equal(result.status, "incomplete");
  assert.match(result.reason, /infrastructure error:.*disco full/);
  assert.deepEqual(states, { a: "failed", b: "done", c: "pending" });
  assert.match(partOf(record, "a").summary, /infrastructure error/);
  assert.equal(record.status, "incomplete");
  assert.ok(record.end);
  assert.ok(!fake.state.calls.includes("c"));
  assert.equal(record.finalCheck, null);
});

test("a passing write failure is retried and the part ends done", async () => {
  let failures = 2;
  const write = async (folder, record) => {
    if (record.parts[0].state === "done" && failures-- > 0) throw new Error("locked");
    return writeRecord(folder, record);
  };
  const { result, states } = await run([readerPart("a")], { write });
  assert.equal(states.a, "done");
  assert.equal(result.code, 0);
});

test("the quota read that throws in the second wave closes the record as incomplete, without starting new parts", async () => {
  const decisions = ["normal"];
  const readQuota = async () => { if (decisions.length === 0) throw new Error("quota outside do ar"); return decisions.shift(); };
  const { result, states, record, fake } = await run(
    [readerPart("a"), readerPart("b", { dependsOn: ["a"] })],
    { readQuota },
  );
  assert.equal(result.code, 1);
  assert.equal(result.status, "incomplete");
  assert.match(record.reason, /quota outside do ar/);
  assert.deepEqual(states, { a: "done", b: "pending" });
  assert.deepEqual(fake.state.calls, ["a"]);
});

test("a base that does not exist is refused before creating anything", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  await assert.rejects(
    runPlan({
      plan: testPlan([readerPart("a")]), repoRoot: repo.root, tempFolder: repo.tempFolder,
      executionsFolder: repo.executionsFolder, adapters: { gemini: async () => {} }, base: "does-not-exist",
    }),
    (error) => error instanceof ExecutionError && /invalid base/.test(error.message),
  );
  assert.equal(existsSync(repo.executionsFolder), false);
});

test("aborted signal: kills the adapter and the check in progress, records the parts as interrupted and the execution as interrupted", async () => {
  const controller = new AbortController();
  const runCheck = (data) => {
    setTimeout(() => controller.abort(), 500);
    return realCheck(data);
  };
  const start = Date.now();
  const { result, record, states, fake } = await run(
    [
      writerPart("a", { files: ["SLOW.txt"] }),
      readerPart("b"),
      readerPart("c", { dependsOn: ["a"] }),
    ],
    { script: { a: { files: { "SLOW.txt": "x" } }, b: { wait: 20_000 } }, signal: controller.signal, runCheck },
  );
  assert.ok(Date.now() - start < 25_000, "did not wait for the check's 30 s nor the adapter's 20 s");
  assert.equal(result.code, 1);
  assert.equal(result.status, "interrupted");
  assert.equal(record.reason, "interrupted by signal");
  assert.deepEqual(states, { a: "failed", b: "failed", c: "pending" });
  assert.equal(partOf(record, "a").summary, "interrupted");
  assert.match(partOf(record, "b").summary, /^interrupted \(Error: /);
  assert.equal(record.finalCheck, null);
  assert.ok(!fake.state.calls.includes("c"));
});

test("signal already aborted at the start: no part runs and the execution stays interrupted", async () => {
  const { result, states, fake } = await run([readerPart("a")], { signal: AbortSignal.abort() });
  assert.equal(result.status, "interrupted");
  assert.equal(states.a, "pending");
  assert.deepEqual(fake.state.calls, []);
});

test("interrupted before a part of the wave starts: its worktree leaves and the part stays pending", async () => {
  const controller = new AbortController();
  const { repo, result, states } = await run([readerPart("a"), readerPart("b")], {
    script: { a: { onRun: async () => controller.abort() } }, maxConcurrent: 1, signal: controller.signal,
  });
  const worktrees = path.join(path.dirname(repo.root), "repo.worktrees", result.id);
  assert.deepEqual(states, { a: "failed", b: "pending" });
  assert.equal(existsSync(path.join(worktrees, "a")), true, "the one of whoever was running stays for inspection");
  assert.equal(existsSync(path.join(worktrees, "b")), false);
});

test("write failure in the middle of the wave: the worktree of whoever did not start leaves", async () => {
  const write = async (folder, record) => {
    if (record.parts[0].state === "done") throw new Error("disco full");
    return writeRecord(folder, record);
  };
  const { repo, result, states } = await run([readerPart("a"), readerPart("b")], { write, maxConcurrent: 1 });
  assert.equal(states.b, "pending");
  assert.equal(existsSync(path.join(path.dirname(repo.root), "repo.worktrees", result.id, "b")), false);
});

test("the part stopped by quota records the reason in the summary and stays pending, without an attempt", async () => {
  const { record } = await run(
    [readerPart("a"), readerPart("b", { dependsOn: ["a"] }), readerPart("c", { dependsOn: ["b"] })],
    { quota: "gemini-at-limit" },
  );
  const [a, b, c] = ["a", "b", "c"].map((id) => record.parts.find((part) => part.id === id));
  assert.deepEqual([a.state, b.state, c.state], ["pending", "pending", "pending"]);
  assert.equal(a.summary, "Gemini at the quota limit, and the reserve opencode is unavailable");
  assert.match(b.summary, /waits for "a", pending because of the quota/);
  assert.match(c.summary, /waits for "b", pending because of the quota/);
  assert.deepEqual([a.attempts, b.attempts, c.attempts], [0, 0, 0]);
});

test("the quota that could not be read in the first wave: incomplete, no adapter called and the record closed", async () => {
  const { result, fake, record, states } = await run([readerPart("a")], {
    readQuota: async () => { throw new Error("quota outside do ar"); },
  });
  assert.equal(result.code, 1);
  assert.deepEqual(fake.state.calls, []);
  assert.equal(record.status, "incomplete");
  assert.match(record.reason, /quota outside do ar/);
  assert.ok(record.end);
  assert.equal(states.a, "pending");
});

test("with --ignore-limit the quota is not even read", async () => {
  let reads = 0;
  await run([readerPart("a")], { ignoreLimit: true, readQuota: async () => { reads++; return "both-at-limit"; } });
  assert.equal(reads, 0);
});

test("a whole wave blocked by a failed dependency: the quota is not read again", async () => {
  let reads = 0;
  const { states } = await run([readerPart("a"), readerPart("b", { dependsOn: ["a"] })], {
    script: { a: { unrequested: ["x.js"] } }, readQuota: async () => { reads++; return "normal"; },
  });
  assert.deepEqual(states, { a: "failed", b: "blocked" });
  assert.equal(reads, 1);
});

test("a whole wave postponed by a pending dependency: the quota is not read again", async () => {
  let reads = 0;
  const { states } = await run([readerPart("a"), readerPart("b", { dependsOn: ["a"] })], {
    readQuota: async () => { reads++; return "gemini-at-limit"; },
  });
  assert.deepEqual(states, { a: "pending", b: "pending" });
  assert.equal(reads, 1);
});

test("a two-wave plan reads the quota exactly once per wave", async () => {
  const events = [];
  const onRun = (id) => () => { events.push(id); };
  const { result, states } = await run(
    [readerPart("a"), readerPart("b"), readerPart("c", { dependsOn: ["a"] }), readerPart("d", { dependsOn: ["b"] })],
    {
      script: { a: { onRun: onRun("a") }, b: { onRun: onRun("b") }, c: { onRun: onRun("c") }, d: { onRun: onRun("d") } },
      readQuota: async () => { events.push("quota"); return "normal"; },
    },
  );
  assert.equal(result.code, 0);
  assert.deepEqual(states, { a: "done", b: "done", c: "done", d: "done" });
  assert.equal(events.filter((event) => event === "quota").length, 2);
  assert.equal(events[0], "quota");
  assert.deepEqual(events.slice(1, 3).sort(), ["a", "b"]);
  assert.equal(events[3], "quota");
  assert.deepEqual(events.slice(4).sort(), ["c", "d"]);
});

test("interruption after a part postponed by quota: interrupted, not stopped-by-quota", async () => {
  const controller = new AbortController();
  const { result, states } = await run(
    [readerPart("a"), writerPart("c", { role: "rule", review: true, files: ["c/"] }), readerPart("d", { dependsOn: ["c"] })],
    { quota: "gemini-at-limit", signal: controller.signal, script: { c: { onRun: async () => controller.abort() } } },
  );
  assert.equal(states.a, "pending");
  assert.equal(states.d, "pending");
  assert.equal(result.status, "interrupted");
  assert.equal(result.code, 1);
});

test("writes the plan to plan.json before the first record, and the record carries each part's worktree and sha", async () => {
  const parts = [writerPart("a")];
  const { result, record } = await run(parts, { script: { a: { files: { "a/x.txt": "1" } } } });
  assert.deepEqual(JSON.parse(await readFile(path.join(result.executionFolder, "plan.json"), "utf8")), testPlan(parts));
  const part = record.parts[0];
  assert.equal(part.worktree.attempt, 1);
  assert.equal(part.worktree.branch, `soul-agents/${result.id}/a`);
  assert.match(part.sha, /^[0-9a-f]{40}$/);
});

test("worktree left behind by a dead process (no record) is not reused: the part uses the next attempt", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  const id = "20260105-030409-a1b2";
  const leftover = await createWorktree({ repoRoot: repo.root, tempFolder: repo.tempFolder, execution: id, part: "a", base: "main" });
  const fake = createFakeAdapter({ a: { files: { "a/x.txt": "1" } } });
  const result = await runPlan({
    plan: testPlan([writerPart("a")]), repoRoot: repo.root, tempFolder: repo.tempFolder,
    executionsFolder: repo.executionsFolder, adapters: { gemini: fake.adapter, implementer: fake.adapter },
    base: "main", readQuota: async () => "normal", generateId: () => id, reviewer: createFakeReviewer().reviewer,
  });
  const record = await readRecord(result.executionFolder);
  assert.equal(result.code, 0);
  assert.equal(record.parts[0].worktree.attempt, 2);
  assert.equal(record.parts[0].worktree.branch, `soul-agents/${id}/a.2`);
  assert.equal(existsSync(leftover.folder), true, "the leftover worktree stays where it was");
  assert.equal(existsSync(`${leftover.folder}.2`), false, "the one from attempt 2 left after the merge");
});

test("leftover of the final check from a dead process is not reused: the check runs in the next attempt and only that one is removed", async () => {
  const repo = await createRepositoryWithCheck();
  repos.push(repo);
  const id = "20260105-030409-c3d4";
  const leftover = await createWorktree({ repoRoot: repo.root, tempFolder: repo.tempFolder, execution: id, part: "check-final", base: "main" });
  const fake = createFakeAdapter({ a: { files: { "a/x.txt": "1" } } });
  const result = await runPlan({
    plan: testPlan([writerPart("a")]), repoRoot: repo.root, tempFolder: repo.tempFolder,
    executionsFolder: repo.executionsFolder, adapters: { gemini: fake.adapter, implementer: fake.adapter },
    base: "main", readQuota: async () => "normal", generateId: () => id, reviewer: createFakeReviewer().reviewer,
  });
  assert.equal(result.code, 0);
  assert.equal(existsSync(leftover.folder), true);
  assert.equal(existsSync(`${leftover.folder}.2`), false);
});
