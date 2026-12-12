import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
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

// Entrega ao corpo os streams de registro que o rodarProcesso abrir.
async function observandoORegistro(corpo) {
  const original = fs.createWriteStream;
  const abertos = [];
  fs.createWriteStream = (...argumentos) => {
    const stream = original(...argumentos);
    abertos.push(stream);
    return stream;
  };
  syncBuiltinESMExports();
  try {
    await corpo(abertos);
  } finally {
    fs.createWriteStream = original;
    syncBuiltinESMExports();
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

const spawnQueLanca = (erro) => () => { throw erro; };

test("spawn síncrono que lança só rejeita, com o erro original, depois de o registro fechar", () =>
  comPasta((pasta, registro) =>
    observandoORegistro(async (abertos) => {
      const erroDoSpawn = new Error("spawn quebrou");
      const promessa = rodarProcesso({ comando: "x", argumentos: [], cwd: pasta, prazoEmMs: 5000, registro, iniciar: spawnQueLanca(erroDoSpawn) });
      await assert.rejects(promessa, (erro) => erro === erroDoSpawn);
      assert.equal(abertos.length, 1);
      assert.equal(abertos[0].closed, true);
    })));

test("comando que não existe só rejeita depois de o registro fechar", () =>
  comPasta((pasta, registro) =>
    observandoORegistro(async (abertos) => {
      await assert.rejects(rodarProcesso({ comando: "comando-que-nao-existe-agy", argumentos: [], prazoEmMs: 5000, cwd: pasta, registro }), { code: "ENOENT" });
      assert.equal(abertos.length, 1);
      assert.equal(abertos[0].closed, true);
    })));

test("registro impossível de abrir: o spawn que lança rejeita com o erro do spawn, sem exceção solta", () =>
  comPasta((pasta) =>
    observandoORegistro(async (abertos) => {
      const erroDoSpawn = new Error("spawn quebrou");
      const registro = path.join(pasta, "nao-existe", "registro.log");
      const promessa = rodarProcesso({ comando: "x", argumentos: [], cwd: pasta, prazoEmMs: 5000, registro, iniciar: spawnQueLanca(erroDoSpawn) });
      await assert.rejects(promessa, (erro) => erro === erroDoSpawn);
      assert.equal(abertos[0].closed, true);
    })));

test("falha depois de o registro já ter fechado rejeita na hora, em vez de ficar pendente", () =>
  comPasta((pasta) =>
    observandoORegistro(async (abertos) => {
      const filho = filhoFalso();
      const registro = path.join(pasta, "nao-existe", "registro.log");
      const promessa = rodarProcesso({ comando: "x", argumentos: [], cwd: pasta, prazoEmMs: 20_000, registro, iniciar: () => filho, matar: () => {} });
      await new Promise((r) => abertos[0].once("close", r));
      filho.emit("close", null);
      await assert.rejects(promessa, { code: "ENOENT" });
    })));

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

test("a entrada dada chega inteira ao stdin do processo, com acentos e sem limite de linha de comando", () =>
  comPasta(async (pasta, registro) => {
    const entrada = `ação\n${"x".repeat(200_000)}`;
    const codigo = 'let t = ""; process.stdin.setEncoding("utf8").on("data", (p) => (t += p)).on("end", () => console.log(t.length + ":" + t.slice(0, 4)))';
    const saida = await rodarProcesso({ ...node(codigo), cwd: pasta, registro, entrada });
    assert.equal(saida.stdout.trim(), `${entrada.length}:ação`);
  }));

test("processo que sai sem ler a entrada (EPIPE) não é falha: devolve o código dele", () =>
  comPasta(async (pasta, registro) => {
    const saida = await rodarProcesso({ ...node("process.exit(4)"), cwd: pasta, registro, entrada: "y".repeat(5_000_000) });
    assert.equal(saida.codigo, 4);
  }));

function filhoFalso() {
  const filho = new EventEmitter();
  filho.pid = 123;
  filho.stdin = new PassThrough();
  filho.stdout = new PassThrough();
  filho.stderr = new PassThrough();
  return filho;
}

test("erro do stdin que não é EPIPE/EOF mata a árvore se o processo ainda não saiu", () =>
  comPasta(async (pasta, registro) => {
    const filho = filhoFalso();
    const mortes = [];
    const promessa = rodarProcesso({ comando: "x", argumentos: [], cwd: pasta, prazoEmMs: 20_000, registro, entrada: "e", iniciar: () => filho, matar: (f) => mortes.push(f) });
    filho.stdin.emit("error", Object.assign(new Error("disco"), { code: "EIO" }));
    assert.equal(mortes.length, 1);
    filho.stdout.end();
    filho.stderr.end();
    filho.emit("close", null);
    await assert.rejects(promessa, /disco/);
  }));

test("erro do stdin depois de o processo sair não mata a árvore", () =>
  comPasta(async (pasta, registro) => {
    const filho = filhoFalso();
    const mortes = [];
    const promessa = rodarProcesso({ comando: "x", argumentos: [], cwd: pasta, prazoEmMs: 20_000, registro, entrada: "e", iniciar: () => filho, matar: (f) => mortes.push(f) });
    filho.emit("exit", 0);
    filho.stdin.emit("error", Object.assign(new Error("disco"), { code: "EIO" }));
    assert.equal(mortes.length, 0);
    filho.stdout.end();
    filho.stderr.end();
    filho.emit("close", 0);
    await assert.rejects(promessa, /disco/);
  }));

test("EPIPE e EOF do stdin não matam a árvore nem viram falha", () =>
  comPasta(async (pasta, registro) => {
    const filho = filhoFalso();
    const mortes = [];
    const promessa = rodarProcesso({ comando: "x", argumentos: [], cwd: pasta, prazoEmMs: 20_000, registro, entrada: "e", iniciar: () => filho, matar: (f) => mortes.push(f) });
    filho.stdin.emit("error", Object.assign(new Error("a"), { code: "EPIPE" }));
    filho.stdin.emit("error", Object.assign(new Error("b"), { code: "EOF" }));
    filho.stdout.end();
    filho.stderr.end();
    filho.emit("close", 0);
    assert.equal((await promessa).codigo, 0);
    assert.equal(mortes.length, 0);
  }));
