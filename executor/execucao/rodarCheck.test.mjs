import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { matarArvore } from "../adaptadores/comum/matarArvore.mjs";
import { rodarCheck } from "./rodarCheck.mjs";

async function comPasta(corpo) {
  const pasta = await mkdtemp(path.join(tmpdir(), "alma-check-"));
  try {
    await corpo(pasta, path.join(pasta, "check.log"));
  } finally {
    await rm(pasta, { recursive: true, force: true, maxRetries: 3 });
  }
}

const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function esperarMorrer(pid, ate = 5000) {
  for (let esperado = 0; vivo(pid) && esperado < ate; esperado += 100) await new Promise((resolve) => setTimeout(resolve, 100));
  return !vivo(pid);
}
const comandoNode = (arquivo) => `"${process.execPath}" "${arquivo}"`;

test("devolve o código e grava o comando e a saída inteira no log", () =>
  comPasta(async (pasta, log) => {
    const script = path.join(pasta, "c.mjs");
    await writeFile(script, 'console.log("ola"); console.error("erro"); process.exit(3);');
    const resultado = await rodarCheck({ comando: comandoNode(script), cwd: pasta, log });
    assert.deepEqual(resultado, { codigo: 3, prazoEsgotado: false, abortado: false });
    const gravado = await readFile(log, "utf8");
    assert.ok(gravado.startsWith("$ ") && gravado.includes("ola") && gravado.includes("erro"));
  }));

test("passou do prazo: mata o processo e o neto dele, e resolve com prazoEsgotado", () =>
  comPasta(async (pasta, log) => {
    const script = path.join(pasta, "pai.mjs");
    await writeFile(script, [
      'import { spawn } from "node:child_process";',
      'import { writeFileSync } from "node:fs";',
      'const neto = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });',
      'writeFileSync("neto.pid", String(neto.pid));',
      "setTimeout(() => {}, 60000);",
    ].join("\n"));
    const resultado = await rodarCheck({ comando: comandoNode(script), cwd: pasta, log, prazoEmMs: 1500 });
    assert.equal(resultado.prazoEsgotado, true);
    assert.equal(resultado.abortado, false);
    const neto = Number(await readFile(path.join(pasta, "neto.pid"), "utf8"));
    assert.equal(await esperarMorrer(neto), true, "o neto também morreu");
  }));

test("sinal abortado mata a árvore e resolve com abortado, sem esperar o prazo", () =>
  comPasta(async (pasta, log) => {
    const script = path.join(pasta, "lento.mjs");
    await writeFile(script, "setTimeout(() => {}, 60000);");
    const controle = new AbortController();
    setTimeout(() => controle.abort(), 400);
    const inicio = Date.now();
    const resultado = await rodarCheck({ comando: comandoNode(script), cwd: pasta, log, sinal: controle.signal });
    assert.equal(resultado.abortado, true);
    assert.equal(resultado.prazoEsgotado, false);
    assert.ok(Date.now() - inicio < 15_000);
  }));

test("sinal já abortado não inicia o check", () =>
  comPasta(async (pasta, log) => {
    const resultado = await rodarCheck({
      comando: "x", cwd: pasta, log, sinal: AbortSignal.abort(),
      iniciar: () => assert.fail("não deveria iniciar"),
    });
    assert.deepEqual(resultado, { codigo: null, prazoEsgotado: false, abortado: true });
  }));

test("se a morte não faz o exit chegar, o segundo prazo resolve com prazoEsgotado", () =>
  comPasta(async (pasta, log) => {
    const script = path.join(pasta, "teimoso.mjs");
    await writeFile(script, "setTimeout(() => {}, 60000);");
    let filho;
    const resultado = await rodarCheck({
      comando: comandoNode(script), cwd: pasta, log, prazoEmMs: 300, prazoDeEncerramentoEmMs: 300,
      matar: (processo) => { filho = processo; }, // a morte "falha"
    });
    assert.deepEqual(resultado, { codigo: null, prazoEsgotado: true, abortado: false });
    matarArvore(filho); // o teste mesmo limpa o processo que sobrou
    assert.equal(await esperarMorrer(filho.pid), true);
  }));

test("abortado, só resolve quando a morte da árvore responde, mesmo com o exit já recebido", () =>
  comPasta(async (pasta, log) => {
    const filho = new EventEmitter();
    const controle = new AbortController();
    let confirmarMorte;
    let resolvida = false;
    const promessa = rodarCheck({
      comando: "x", cwd: pasta, log, sinal: controle.signal, iniciar: () => filho,
      matar: () => new Promise((resolver) => { confirmarMorte = resolver; }),
    });
    promessa.then(() => { resolvida = true; });
    controle.abort();
    filho.emit("exit", 1);
    await new Promise((resolver) => setTimeout(resolver, 100));
    assert.equal(resolvida, false, "devolveu com a árvore possivelmente viva");
    confirmarMorte(true);
    assert.deepEqual(await promessa, { codigo: 1, prazoEsgotado: false, abortado: true });
  }));

test("morte da árvore que nunca responde não prende: o prazo de encerramento resolve com o código do exit", () =>
  comPasta(async (pasta, log) => {
    const filho = new EventEmitter();
    const controle = new AbortController();
    const promessa = rodarCheck({
      comando: "x", cwd: pasta, log, sinal: controle.signal, prazoDeEncerramentoEmMs: 50,
      iniciar: () => filho, matar: () => new Promise(() => {}),
    });
    controle.abort();
    filho.emit("exit", 1);
    assert.deepEqual(await promessa, { codigo: 1, prazoEsgotado: false, abortado: true });
  }));

test("error seguido de exit rejeita uma vez só e não fecha o log duas vezes", () =>
  comPasta(async (pasta, log) => {
    const filho = new EventEmitter();
    const erro = new Error("não nasceu");
    const promessa = rodarCheck({ comando: "x", cwd: pasta, log, iniciar: () => filho });
    filho.emit("error", erro);
    filho.emit("exit", 1);
    filho.emit("error", erro);
    await assert.rejects(promessa, (recebido) => recebido === erro);
  }));

test("spawn que lança de forma síncrona rejeita e fecha o log", () =>
  comPasta(async (pasta, log) => {
    await assert.rejects(rodarCheck({ comando: "x", cwd: pasta, log, iniciar: () => { throw new Error("sem processo"); } }), /sem processo/);
  }));
