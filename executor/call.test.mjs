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
    return { codigo: 0, stdout, stderr };
  } catch (error) {
    return { codigo: error.code, stdout: error.stdout, stderr: error.stderr };
  }
}

test("no arguments, unknown option or unreadable task exits with 2 and says why", async () => {
  assert.match((await run()).stderr, /Usage: node executor\/call\.mjs/);
  assert.equal((await run("gemini", "--modelo", "x")).codigo, 2);
  const unreadable = await run("gemini", "--modo", "leitura", "--tarefa", path.join(tmpdir(), "nao-existe-da-alma.txt"));
  assert.equal(unreadable.codigo, 2);
  assert.match(unreadable.stderr, /could not read the task/);
});

test("request refused before running exits with 2 and only the message", async () => {
  const folder = await mkdtemp(path.join(tmpdir(), "soul-agents-chamar-teste-"));
  try {
    const task = path.join(folder, "tarefa.txt");
    await writeFile(task, "Onde fica X?");
    const { codigo, stdout, stderr } = await run("opencode", "--modo", "implementacao", "--pasta", folder, "--tarefa", task);
    assert.equal(codigo, 2);
    assert.equal(stdout, "");
    assert.match(stderr, /mode implementacao does not exist in opencode/);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
