import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { criarCenarioDePromocao } from "./promocao/promocaoParaTeste.mjs";

const executar = promisify(execFile);
const CLI = fileURLToPath(new URL("./promover.mjs", import.meta.url));
const cenarios = [];
after(() => Promise.all(cenarios.map((c) => c.limpar())));

async function rodar(c, ...argumentos) {
  try {
    const { stdout, stderr } = await executar(process.execPath, [CLI, ...argumentos], { cwd: c.raiz });
    return { codigo: 0, stdout, stderr };
  } catch (erro) {
    return { codigo: erro.code, stdout: erro.stdout, stderr: erro.stderr };
  }
}

async function cenario() {
  const c = await criarCenarioDePromocao();
  cenarios.push(c);
  return c;
}

test("sem argumentos mostra o uso e sai com 2", async () => {
  const c = await cenario();
  const { codigo, stderr } = await rodar(c);
  assert.equal(codigo, 2);
  assert.match(stderr, /Uso: node executor\/promover\.mjs/);
});

test("promove com a mensagem de um arquivo e sai com 0", async () => {
  const c = await cenario();
  const mensagem = path.join(path.dirname(c.raiz), "mensagem.txt");
  await writeFile(mensagem, "Mensagem do dono\n");
  const { codigo, stdout } = await rodar(c, "exec-1", "main", "--mensagem", mensagem);
  assert.equal(codigo, 0, stdout);
  assert.match(stdout, /Promovida: main foi de/);
  assert.equal((await c.git("log", "-1", "--format=%s")).trim(), "Mensagem do dono");
});

test("diz o que ficou sem limpar e ainda sai com 0", async () => {
  const c = await cenario();
  await c.git("branch", "alma/exec-1/uma", "main");
  await c.git("checkout", "-q", "alma/exec-1/uma");
  await c.git("commit", "-q", "--allow-empty", "-m", "tentativa que falhou");
  await c.git("checkout", "-q", "main");
  const { codigo, stdout } = await rodar(c, "exec-1", "main");
  assert.equal(codigo, 0, stdout);
  assert.match(stdout, /Ficou sem limpar, alma\/exec-1\/uma: tem commit que não está na integração/);
});

test("recusa de branch errada sai com 2 e arquivo de mensagem ilegível também", async () => {
  const c = await cenario();
  const outra = await rodar(c, "exec-1", "outra");
  assert.equal(outra.codigo, 2);
  assert.match(outra.stderr, /RecusaDaPromocao/);
  const semArquivo = await rodar(c, "exec-1", "main", "--mensagem", path.join(c.raiz, "nao-existe.txt"));
  assert.equal(semArquivo.codigo, 2);
  assert.match(semArquivo.stderr, /não deu para ler a mensagem/);
});

test("hook que recusa sai com 1 e mostra o stash", async () => {
  const c = await cenario();
  await c.escreverHook("pre-commit", ["exit 1"]);
  const { codigo, stderr } = await rodar(c, "exec-1", "main");
  assert.equal(codigo, 1);
  assert.match(stderr, /FalhaDaPromocao/);
  assert.match(stderr, /Estado guardado no stash [0-9a-f]{40}/);
});

test("execução que não existe sai com 2", async () => {
  const c = await cenario();
  const { codigo, stderr } = await rodar(c, "nao-existe", "main");
  assert.equal(codigo, 2);
  assert.match(stderr, /não existe/);
});
