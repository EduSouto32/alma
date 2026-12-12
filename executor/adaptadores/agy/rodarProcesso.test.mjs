import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { rodarProcesso } from "./rodarProcesso.mjs";

async function comPasta(corpo) {
  const pasta = await mkdtemp(path.join(tmpdir(), "alma-agy-"));
  try {
    await corpo(pasta, path.join(pasta, "registro.log"));
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
}

const node = (codigo, opcoes = {}) => ({ comando: process.execPath, argumentos: ["-e", codigo], prazoEmMs: 20_000, ...opcoes });
const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test("devolve o código e o stdout, e grava stdout e stderr inteiros no registro", () =>
  comPasta(async (pasta, registro) => {
    const saida = await rodarProcesso({ ...node('console.log("ola"); console.error("erro"); process.exit(3)'), cwd: pasta, registro });
    assert.equal(saida.codigo, 3);
    assert.equal(saida.stdout.trim(), "ola");
    assert.equal(saida.prazoEsgotado, false);
    const gravado = await readFile(registro, "utf8");
    assert.ok(gravado.includes("ola") && gravado.includes("erro"));
  }));

test("a entrada vem fechada: quem lê o stdin termina em vez de esperar", () =>
  comPasta(async (pasta, registro) => {
    const saida = await rodarProcesso({ ...node('process.stdin.on("end", () => console.log("fechado")).resume()'), cwd: pasta, registro });
    assert.equal(saida.stdout.trim(), "fechado");
  }));

test("argumento com metacaracteres de shell chega inteiro ao processo", () =>
  comPasta(async (pasta, registro) => {
    const argumento = 'a; echo b && c "d" $(e)';
    const saida = await rodarProcesso({ comando: process.execPath, argumentos: ["-e", "console.log(process.argv[1])", argumento], prazoEmMs: 20_000, cwd: pasta, registro });
    assert.equal(saida.stdout.trim(), argumento);
  }));

test("passou do prazo, mata o processo e a árvore dele", () =>
  comPasta(async (pasta, registro) => {
    const neto = 'const n = require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" }); console.log(n.pid); setTimeout(() => {}, 60000)';
    const saida = await rodarProcesso({ ...node(neto, { prazoEmMs: 1500 }), cwd: pasta, registro });
    assert.equal(saida.prazoEsgotado, true);
    const pidDoNeto = Number(saida.stdout.trim());
    assert.ok(pidDoNeto > 0);
    await new Promise((r) => setTimeout(r, 500));
    assert.equal(vivo(pidDoNeto), false, "o processo neto sobreviveu ao prazo");
  }));

test("comando que não existe rejeita, em vez de ficar pendente", () =>
  comPasta(async (pasta, registro) => {
    await assert.rejects(rodarProcesso({ comando: "comando-que-nao-existe-agy", argumentos: [], prazoEmMs: 5000, cwd: pasta, registro }), /ENOENT/);
  }));

test("o stdout em memória para no teto e o registro guarda tudo", () =>
  comPasta(async (pasta, registro) => {
    const saida = await rodarProcesso({ ...node('process.stdout.write("x".repeat(5000))'), cwd: pasta, registro, tetoDoStdout: 1000 });
    assert.equal(saida.stdout.length, 1000);
    assert.equal((await readFile(registro, "utf8")).length, 5000);
  }));

test("sucesso depois do prazo de saída do processo não vira erro: quem já saiu não é morto", () =>
  comPasta(async (pasta, registro) => {
    // o pai sai na hora, o neto mantém o stdout aberto além do prazo; "exit" vem antes do prazo e "close" depois
    const pai = 'require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 1500)"], { stdio: "inherit" }).unref(); console.log("ok")';
    const saida = await rodarProcesso({ ...node(pai, { prazoEmMs: 500 }), cwd: pasta, registro });
    assert.equal(saida.prazoEsgotado, false);
    assert.equal(saida.codigo, 0);
    assert.equal(saida.stdout.trim(), "ok");
  }));

test("depois do kill, o segundo prazo destrói os streams e resolve com prazoEsgotado", () =>
  comPasta(async (pasta, registro) => {
    const saida = await rodarProcesso({ ...node("setTimeout(() => {}, 60000)", { prazoEmMs: 300 }), cwd: process.cwd(), registro, prazoDeEncerramentoEmMs: 0 });
    assert.equal(saida.prazoEsgotado, true);
    assert.equal(saida.codigo, null);
  }));

test("spawn que lança de forma síncrona rejeita e não deixa o registro aberto", () =>
  comPasta(async (pasta, registro) => {
    await assert.rejects(rodarProcesso({ comando: process.execPath, argumentos: ["a\0b"], prazoEmMs: 5000, cwd: pasta, registro }), /null bytes|ERR_INVALID_ARG_VALUE/);
  }));

test("registro que não pode ser escrito (é uma pasta) rejeita a promise", () =>
  comPasta(async (pasta) => {
    await assert.rejects(rodarProcesso({ ...node('console.log("x")'), cwd: pasta, registro: pasta }), /EISDIR|EPERM|EACCES/);
  }));

test("saiu cedo e um neto segura o stdout: resolve logo depois do exit, sem esperar o prazo inteiro", () =>
  comPasta(async (pasta, registro) => {
    const pai = 'require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 20000)"], { stdio: "inherit" }).unref(); console.log("ok")';
    const inicio = Date.now();
    const saida = await rodarProcesso({ ...node(pai, { prazoEmMs: 60000 }), cwd: process.cwd(), registro, prazoDeEncerramentoEmMs: 300 });
    assert.ok(Date.now() - inicio < 10000, `demorou ${Date.now() - inicio} ms`);
    assert.equal(saida.prazoEsgotado, false);
    assert.equal(saida.codigo, 0);
  }));

test("saiu com 0 mas um neto segura o stdout para sempre: o segundo prazo resolve com o código do exit", () =>
  comPasta(async (pasta, registro) => {
    const pai = 'require("node:child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "inherit" }).unref(); console.log("ok")';
    const saida = await rodarProcesso({ ...node(pai, { prazoEmMs: 400 }), cwd: process.cwd(), registro, prazoDeEncerramentoEmMs: 300 });
    assert.equal(saida.prazoEsgotado, false);
    assert.equal(saida.codigo, 0);
    assert.equal(saida.stdout.trim(), "ok");
  }));

test("sinal abortado durante a execução mata o processo e resolve sem prazoEsgotado", () =>
  comPasta(async (pasta, registro) => {
    const controle = new AbortController();
    setTimeout(() => controle.abort(), 300);
    const inicio = Date.now();
    const saida = await rodarProcesso({ ...node("setTimeout(() => {}, 60000)"), cwd: pasta, registro, sinal: controle.signal });
    assert.equal(saida.prazoEsgotado, false);
    assert.notEqual(saida.codigo, 0);
    assert.ok(Date.now() - inicio < 15_000, "não esperou o prazo inteiro");
  }));

test("sinal já abortado nem inicia o processo", () =>
  comPasta(async (pasta, registro) => {
    const saida = await rodarProcesso({ ...node('require("fs").writeFileSync("rodou.txt", "x")'), cwd: pasta, registro, sinal: AbortSignal.abort() });
    assert.deepEqual(saida, { codigo: null, stdout: "", prazoEsgotado: false });
    await assert.rejects(readFile(path.join(pasta, "rodou.txt")), { code: "ENOENT" });
  }));
