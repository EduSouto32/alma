// Builders for the runPlan tests: a real repository with a check, and a fake agy that writes files.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { runGit } from "../worktrees/runGit.mjs";
import { createRepositoryForTest } from "../worktrees/repositoryForTest.mjs";

/**
 * The test repository's check, driven by files in the folder: FAILURE.txt makes it fail, F1.txt with F2.txt too (only together),
 * SLOW.txt makes it sleep 30 s and DIRTY.txt makes it leave junk.tmp (a new file, not ignored) in the worktree.
 */
export const CHECK_COMMAND = "node verify.mjs";

export async function createRepositoryWithCheck() {
  const repo = await createRepositoryForTest();
  await writeFile(
    path.join(repo.root, "verify.mjs"),
    [
      'import { existsSync, writeFileSync } from "node:fs";',
      'if (existsSync("SLOW.txt")) await new Promise((resolve) => setTimeout(resolve, 30000));',
      'if (existsSync("DIRTY.txt")) writeFileSync("junk.tmp", "x");',
      'process.exit(existsSync("FAILURE.txt") || (existsSync("F1.txt") && existsSync("F2.txt")) ? 1 : 0);',
      "",
    ].join("\n"),
  );
  await runGit(["add", "."], { cwd: repo.root });
  await runGit(["commit", "-m", "check"], { cwd: repo.root });
  return { ...repo, executionsFolder: path.join(path.dirname(repo.root), "executions") };
}

/**
 * An adapter in place of agy. `script` says, by part id, what the part does: { files, status, throws, wait, unrequested, onRun }. With a signal, the wait ends when it aborts (throws).
 * Whoever is not in the script returns DONE without writing. It measures how many parts run at the same time.
 * @param {Record<string, { files?: Record<string, string>, status?: string, throws?: string, wait?: number }>} script
 */
export function createFakeAdapter(script = {}) {
  const state = { calls: [], fixes: [], concurrent: 0, maxConcurrent: 0 };
  const adapter = async (part, { folder, signal }) => {
    // with `fix` (the review findings) the step is the `fix` of the part's script
    const step = (part.fix ? script[part.id]?.fix : script[part.id]) ?? {};
    state.calls.push(part.id);
    if (part.fix) state.fixes.push(part.fix);
    state.concurrent++;
    state.maxConcurrent = Math.max(state.maxConcurrent, state.concurrent);
    try {
      await wait(step.wait ?? 0, signal);
      await step.onRun?.(folder);
      if (step.throws) throw new Error(step.throws);
      for (const [file, content] of Object.entries(step.files ?? {})) {
        await mkdir(path.dirname(path.join(folder, file)), { recursive: true });
        await writeFile(path.join(folder, file), content);
      }
      return { status: step.status ?? "DONE", summary: `done ${part.id}`, pending: "", unrequestedFiles: step.unrequested ?? [] };
    } finally {
      state.concurrent--;
    }
  };
  return { adapter, state };
}

/**
 * A reviewer in place of Claude's agy. `responses` is the sequence of answers, one per call: an object, an Error (throws)
 * or a function (request, options) => answer. After the last one, repeats the last. Keeps the requests received.
 */
export function createFakeReviewer(responses = []) {
  const calls = [];
  const reviewer = async (request, options) => {
    calls.push({ request, options });
    const answer = responses[Math.min(calls.length - 1, responses.length - 1)] ?? verdict("NOT_PROVEN");
    if (answer instanceof Error) throw answer;
    return typeof answer === "function" ? answer(request, options) : answer;
  };
  return { reviewer, calls };
}

export const verdict = (name, findings = [], notChecked = "") => ({ verdict: name, findings, notChecked });

/** A gemini part that writes (role "mechanical"), with its folder. */
export function writerPart(id, changes = {}) {
  return { id, role: "mechanical", task: `Do ${id}.`, done: "Done.", files: [`${id}/`], ...changes };
}

export function readerPart(id, changes = {}) {
  return { id, role: "explore", task: `Where is ${id}?`, done: "The list.", ...changes };
}

export const testPlan = (parts) => ({ format: 1, objective: "Test.", check: CHECK_COMMAND, parts });

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    const onAbort = () => { clearTimeout(timer); reject(new Error("aborted")); };
    const timer = setTimeout(() => { signal?.removeEventListener("abort", onAbort); resolve(); }, ms);
    if (signal?.aborted) onAbort();
    else signal?.addEventListener("abort", onAbort, { once: true });
  });
}
