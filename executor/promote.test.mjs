import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createPromotionScenario } from "./promotion/promotionForTest.mjs";

const execute = promisify(execFile);
const CLI = fileURLToPath(new URL("./promote.mjs", import.meta.url));
const scenarios = [];
after(() => Promise.all(scenarios.map((s) => s.limpar())));

async function run(s, ...args) {
  try {
    const { stdout, stderr } = await execute(process.execPath, [CLI, ...args], { cwd: s.raiz });
    return { codigo: 0, stdout, stderr };
  } catch (error) {
    return { codigo: error.code, stdout: error.stdout, stderr: error.stderr };
  }
}

async function scenario() {
  const s = await createPromotionScenario();
  scenarios.push(s);
  return s;
}

test("no arguments shows the usage and exits with 2", async () => {
  const s = await scenario();
  const { codigo, stderr } = await run(s);
  assert.equal(codigo, 2);
  assert.match(stderr, /Usage: node executor\/promote\.mjs/);
});

test("promotes with the message from a file and exits with 0", async () => {
  const s = await scenario();
  const message = path.join(path.dirname(s.raiz), "mensagem.txt");
  await writeFile(message, "Owner's message\n");
  const { codigo, stdout } = await run(s, "exec-1", "main", "--mensagem", message);
  assert.equal(codigo, 0, stdout);
  assert.match(stdout, /Promoted: main moved from/);
  assert.equal((await s.git("log", "-1", "--format=%s")).trim(), "Owner's message");
});

test("refused wrong branch exits with 2, and an unreadable message file also does", async () => {
  const s = await scenario();
  const other = await run(s, "exec-1", "other");
  assert.equal(other.codigo, 2);
  assert.match(other.stderr, /PromotionRejection/);
  const noFile = await run(s, "exec-1", "main", "--mensagem", path.join(s.raiz, "nao-existe.txt"));
  assert.equal(noFile.codigo, 2);
  assert.match(noFile.stderr, /could not read the message/);
});

test("hook that refuses exits with 1 and shows the stash", async () => {
  const s = await scenario();
  await s.escreverHook("pre-commit", ["exit 1"]);
  const { codigo, stderr } = await run(s, "exec-1", "main");
  assert.equal(codigo, 1);
  assert.match(stderr, /PromotionFailure/);
  assert.match(stderr, /State saved in stash [0-9a-f]{40}/);
});

test("execution that does not exist exits with 2", async () => {
  const s = await scenario();
  const { codigo, stderr } = await run(s, "nao-existe", "main");
  assert.equal(codigo, 2);
  assert.match(stderr, /does not exist/);
});
