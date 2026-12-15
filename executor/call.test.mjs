import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const executar = promisify(execFile);
const CLI = fileURLToPath(new URL("./call.mjs", import.meta.url));

async function rodar(...argumentos) {
  try {
    const { stdout, stderr } = await executar(process.execPath, [CLI, ...argumentos]);
    return { codigo: 0, stdout, stderr };
  } catch (erro) {
    return { codigo: erro.code, stdout: erro.stdout, stderr: erro.stderr };
  }
}

test("sem argumentos, opção desconhecida ou tarefa ilegível sai com 2 e diz por quê", async () => {
  assert.match((await rodar()).stderr, /Uso: node executor\/call\.mjs/);
  assert.equal((await rodar("gemini", "--modelo", "x")).codigo, 2);
  const ilegivel = await rodar("gemini", "--modo", "leitura", "--tarefa", path.join(tmpdir(), "nao-existe-da-alma.txt"));
  assert.equal(ilegivel.codigo, 2);
  assert.match(ilegivel.stderr, /não deu para ler a tarefa/);
});

test("pedido recusado antes de rodar sai com 2 e só a mensagem", async () => {
  const pasta = await mkdtemp(path.join(tmpdir(), "soul-agents-chamar-teste-"));
  try {
    const tarefa = path.join(pasta, "tarefa.txt");
    await writeFile(tarefa, "Onde fica X?");
    const { codigo, stdout, stderr } = await rodar("opencode", "--modo", "implementacao", "--pasta", pasta, "--tarefa", tarefa);
    assert.equal(codigo, 2);
    assert.equal(stdout, "");
    assert.match(stderr, /modo implementacao não existe no opencode/);
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
});
