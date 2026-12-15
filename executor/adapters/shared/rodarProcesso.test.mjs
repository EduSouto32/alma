import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { EventEmitter, once } from "node:events";
import { createServer } from "node:net";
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

// O neto é reconhecido pela conexão que ele mantém, que só fecha quando ele morre: o PID não serve, porque o sistema o reaproveita.
test("mata o processo e a árvore dele", { timeout: 30_000 }, () =>
  comPasta(async (pasta, registro) => {
    const servidor = createServer().listen(0, "127.0.0.1");
    await once(servidor, "listening");
    const controle = new AbortController();
    const conectou = once(servidor, "connection", { signal: AbortSignal.timeout(15_000) });
    const neto = `require("node:net").connect(${servidor.address().port}, "127.0.0.1"); setTimeout(() => {}, 60000)`;
    const pai = `require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(neto)}], { stdio: "ignore" }); setTimeout(() => {}, 60000)`;
    const promessa = rodarProcesso({ ...node(pai, { prazoEmMs: 60_000 }), cwd: pasta, registro, sinal: controle.signal });
    let conexao;
    try {
      [conexao] = await conectou;
      const netoMorreu = new Promise((resolver) => { conexao.on("error", () => {}).on("close", () => resolver(true)).resume(); });
      controle.abort();
      await promessa;
      const desistiu = new Promise((resolver) => setTimeout(resolver, 5000, false).unref());
      assert.equal(await Promise.race([netoMorreu, desistiu]), true, "o processo neto sobreviveu");
    } finally {
      controle.abort();
      await promessa;
      conexao?.destroy();
      servidor.close();
    }
  }));

test("passou do prazo, manda matar a árvore e diz prazoEsgotado", () =>
  comPasta(async (pasta, registro) => {
    const filho = filhoFalso();
    const mortes = [];
    const matar = (f) => { mortes.push(f); f.emit("exit", 1); f.emit("close", 1); return Promise.resolve(true); };
    const saida = await rodarProcesso({ comando: "x", argumentos: [], cwd: pasta, prazoEmMs: 20, registro, iniciar: () => filho, matar });
    assert.deepEqual(mortes, [filho]);
    assert.equal(saida.prazoEsgotado, true);
  }));

test("depois do kill, só resolve quando a morte da árvore responde, mesmo com o filho já fechado", () =>
  comPasta(async (pasta, registro) => {
    const filho = filhoFalso();
    let confirmarMorte;
    let resolvida = false;
    const controle = new AbortController();
    const promessa = rodarProcesso({ comando: "x", argumentos: [], cwd: pasta, prazoEmMs: 20_000, registro, sinal: controle.signal, iniciar: () => filho, matar: () => new Promise((r) => { confirmarMorte = r; }) });
    promessa.then(() => { resolvida = true; });
    controle.abort();
    filho.emit("exit", 1);
    filho.emit("close", 1);
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(resolvida, false, "devolveu com a árvore possivelmente viva");
    confirmarMorte(true);
    assert.equal((await promessa).codigo, 1);
  }));

test("morte da árvore que nunca responde não prende: o prazo de encerramento resolve com o código do exit", () =>
  comPasta(async (pasta, registro) => {
    const filho = filhoFalso();
    const controle = new AbortController();
    const promessa = rodarProcesso({ comando: "x", argumentos: [], cwd: pasta, prazoEmMs: 20_000, registro, sinal: controle.signal, prazoDeEncerramentoEmMs: 50, iniciar: () => filho, matar: () => new Promise(() => {}) });
    controle.abort();
    filho.emit("exit", 1);
    filho.emit("close", 1);
    assert.equal((await promessa).codigo, 1);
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

// No Windows, o Node repõe sozinho variáveis do sistema (PATH, TEMP...): o que se prova é que a do processo pai não passa.
test("com ambiente dado, o processo filho não herda as variáveis do pai", () =>
  comPasta(async (pasta, registro) => {
    process.env.ALMA_TESTE_HERDADA = "do pai";
    try {
      const codigo = "console.log(JSON.stringify([process.env.ALMA_TESTE_AMBIENTE ?? null, process.env.ALMA_TESTE_HERDADA ?? null]))";
      const saida = await rodarProcesso({ ...node(codigo), cwd: pasta, registro, ambiente: { ALMA_TESTE_AMBIENTE: "isolado" } });
      assert.equal(saida.codigo, 0);
      assert.deepEqual(JSON.parse(saida.stdout), ["isolado", null]);
    } finally {
      delete process.env.ALMA_TESTE_HERDADA;
    }
  }));

test("sem ambiente dado, não passa env ao spawn; com ambiente, repassa exatamente o objeto", () =>
  comPasta(async (pasta, registro) => {
    const opcoesSemEnv = await capturarOpcoesDoSpawn(pasta, registro);
    assert.equal("env" in opcoesSemEnv, false);

    const ambiente = { APENAS_ESTA: "1" };
    const opcoesComEnv = await capturarOpcoesDoSpawn(pasta, registro, ambiente);
    assert.equal(opcoesComEnv.env, ambiente);
  }));

async function capturarOpcoesDoSpawn(pasta, registro, ambiente) {
  let opcoesRecebidas;
  const filho = filhoFalso();
  const promessa = rodarProcesso({
    comando: "x", argumentos: [], cwd: pasta, prazoEmMs: 5000, registro, ambiente,
    iniciar: (_comando, _argumentos, opcoes) => { opcoesRecebidas = opcoes; return filho; },
  });
  filho.stdout.end();
  filho.stderr.end();
  filho.emit("close", 0);
  await promessa;
  return opcoesRecebidas;
}

test("aoLerStderr recebe o stderr enquanto o processo roda, e ele continua indo para o registro", () =>
  comPasta(async (pasta, registro) => {
    const controle = new AbortController();
    const inicio = Date.now();
    const saida = await rodarProcesso({
      ...node('console.error("acabou a cota"); setTimeout(() => {}, 60_000)'), cwd: pasta, registro, prazoEmMs: 50_000, sinal: controle.signal,
      aoLerStderr: (pedaco) => { if (pedaco.includes("acabou")) controle.abort(); },
    });
    assert.equal(saida.prazoEsgotado, false);
    assert.ok(Date.now() - inicio < 40_000);
    assert.match(await readFile(registro, "utf8"), /acabou a cota/);
  }));
