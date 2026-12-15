import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execute = promisify(execFile);
const CLI = fileURLToPath(new URL("./call.mjs", import.meta.url));

async function run(...args) {
  try {
    const { stdout, stderr } = await execute(process.execPath, [CLI, ...args]);
    return { code: 0, stdout, stderr };
  } catch (error) {
    return { code: error.code, stdout: error.stdout, stderr: error.stderr };
  }
}

test("no arguments, unknown option or unreadable task exits with 2 and says why", async () => {
  assert.match((await run()).stderr, /Usage: node executor\/call\.mjs/);
  assert.equal((await run("gemini", "--model", "x")).code, 2);
  const unreadable = await run("gemini", "--mode", "read", "--task", path.join(tmpdir(), "does-not-exist-in-soul-agents.txt"));
  assert.equal(unreadable.code, 2);
  assert.match(unreadable.stderr, /could not read the task/);
});

test("request refused before running exits with 2 and only the message", async () => {
  const folder = await mkdtemp(path.join(tmpdir(), "soul-agents-call-test-2-"));
  try {
    const task = path.join(folder, "task.txt");
    await writeFile(task, "Where is X?");
    const { code, stdout, stderr } = await run("opencode", "--mode", "implement", "--folder", folder, "--task", task);
    assert.equal(code, 2);
    assert.equal(stdout, "");
    assert.match(stderr, /mode implement does not exist in opencode/);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
