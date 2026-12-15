import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { ARQUIVO_DA_TRAVA, processoEstaVivo, travarExecucao } from "./travarExecucao.mjs";

let raiz;
let contador = 0;
before(async () => {
  raiz = await mkdtemp(path.join(tmpdir(), "trava-"));
});
after(() => rm(raiz, { recursive: true, force: true }));

async function novaPasta() {
  const pasta = path.join(raiz, String(contador++));
  await mkdir(pasta);
  return pasta;
}

const vivo = () => true;
const morto = () => false;

test("cria a trava com pid, instante e token e a apaga ao liberar", async () => {
  const pasta = await novaPasta();
  const { liberar } = await travarExecucao(pasta, { pid: 4321, agora: () => new Date("2026-01-02T03:04:05.000Z") });
  const gravado = JSON.parse(await readFile(path.join(pasta, ARQUIVO_DA_TRAVA), "utf8"));
  assert.equal(gravado.pid, 4321);
  assert.equal(gravado.instante, "2026-01-02T03:04:05.000Z");
  assert.ok(gravado.token);
  await liberar();
  assert.deepEqual(await readdir(pasta), []);
});

test("recusa com o pid e o caminho quando o dono está vivo", async () => {
  const pasta = await novaPasta();
  await travarExecucao(pasta, { pid: 777 });
  await assert.rejects(travarExecucao(pasta, { processoVivo: vivo }), (erro) => {
    assert.ok(erro instanceof ErroDeExecucao);
    assert.match(erro.message, /777/);
    assert.ok(erro.message.includes(path.join(pasta, ARQUIVO_DA_TRAVA)));
    return true;
  });
});

test("assume a trava de um processo morto", async () => {
  const pasta = await novaPasta();
  await travarExecucao(pasta, { pid: 777 });
  const { liberar } = await travarExecucao(pasta, { processoVivo: morto, pid: 888 });
  assert.equal(JSON.parse(await readFile(path.join(pasta, ARQUIVO_DA_TRAVA), "utf8")).pid, 888);
  await liberar();
  assert.deepEqual(await readdir(pasta), []);
});

for (const [nome, texto] of [["vazia", ""], ["ilegível", "{não é json"], ["sem token", '{"pid":5}'], ["sem pid", '{"token":"x"}']]) {
  test(`recusa trava ${nome} sem assumi-la`, async () => {
    const pasta = await novaPasta();
    await writeFile(path.join(pasta, ARQUIVO_DA_TRAVA), texto);
    await assert.rejects(travarExecucao(pasta, { processoVivo: morto }), (erro) => erro instanceof ErroDeExecucao && /ilegível ou vazia/.test(erro.message));
    assert.equal(await readFile(path.join(pasta, ARQUIVO_DA_TRAVA), "utf8"), texto);
  });
}

test("liberar não apaga a trava que passou a ser de outro", async () => {
  const pasta = await novaPasta();
  const primeiro = await travarExecucao(pasta, { pid: 1 });
  const caminho = path.join(pasta, ARQUIVO_DA_TRAVA);
  await rm(caminho);
  await travarExecucao(pasta, { pid: 2 });
  await primeiro.liberar();
  assert.equal(JSON.parse(await readFile(caminho, "utf8")).pid, 2);
});

test("liberar sem a trava no lugar não falha", async () => {
  const pasta = await novaPasta();
  const { liberar } = await travarExecucao(pasta);
  await rm(path.join(pasta, ARQUIVO_DA_TRAVA));
  await liberar();
});

test("processoEstaVivo: o próprio processo está vivo e um pid encerrado não", async () => {
  assert.equal(processoEstaVivo(process.pid), true);
  const filho = spawn(process.execPath, ["-e", ""]);
  await new Promise((resolver) => filho.on("exit", resolver));
  assert.equal(processoEstaVivo(filho.pid), false);
});

const URL_DA_TRAVA = new URL("./travarExecucao.mjs", import.meta.url).href;
const SCRIPT_DO_FILHO = `
const { travarExecucao } = await import(${JSON.stringify(URL_DA_TRAVA)});
const [pasta, alvo] = process.argv.slice(1);
while (Date.now() < Number(alvo)) {}
try {
  const trava = await travarExecucao(pasta);
  console.log("ganhou");
  process.stdin.resume();
  process.stdin.on("end", () => trava.liberar().then(() => process.exit(0)));
} catch (erro) {
  console.log("recusou:" + erro.name);
  process.exit(0);
}`;

test("disputa real entre processos filhos pela mesma trava morta: só um assume", async () => {
  const pasta = await novaPasta();
  const morto = spawn(process.execPath, ["-e", ""]);
  await new Promise((resolver) => morto.on("exit", resolver));
  await writeFile(path.join(pasta, ARQUIVO_DA_TRAVA), JSON.stringify({ pid: morto.pid, instante: "2026-01-01T00:00:00.000Z", token: "antigo" }));

  const alvo = Date.now() + 1500;
  const filhos = Array.from({ length: 6 }, () => {
    const filho = spawn(process.execPath, ["--input-type=module", "-e", SCRIPT_DO_FILHO, pasta, String(alvo)], { stdio: ["pipe", "pipe", "inherit"] });
    const saida = new Promise((resolver) => {
      let texto = "";
      filho.stdout.on("data", (pedaco) => {
        texto += pedaco;
        if (texto.includes("\n")) resolver(texto.trim());
      });
      filho.on("exit", () => resolver(texto.trim()));
    });
    const encerrado = new Promise((resolver) => filho.on("exit", resolver));
    return { filho, saida, encerrado };
  });

  try {
    const resultados = await Promise.all(filhos.map((f) => f.saida));
    assert.equal(resultados.filter((r) => r === "ganhou").length, 1, `resultados: ${resultados.join(", ")}`);
    assert.equal(resultados.filter((r) => r === "recusou:ErroDeExecucao").length, 5, `resultados: ${resultados.join(", ")}`);
    const dono = JSON.parse(await readFile(path.join(pasta, ARQUIVO_DA_TRAVA), "utf8"));
    assert.notEqual(dono.token, "antigo");
  } finally {
    for (const { filho } of filhos) filho.stdin.end();
    await Promise.all(filhos.map((f) => f.encerrado));
  }
  assert.deepEqual(await readdir(pasta), [], "a trava do ganhador foi liberada; nem guarda nem .morta sobraram");
});

test("recusa quando outra tomada está em andamento (guarda presente), sem mexer na trava morta", async () => {
  const pasta = await novaPasta();
  await travarExecucao(pasta, { pid: 777 });
  await writeFile(path.join(pasta, `${ARQUIVO_DA_TRAVA}.tomada`), "999");
  await assert.rejects(travarExecucao(pasta, { processoVivo: morto }), (erro) => erro instanceof ErroDeExecucao && /tomando a trava/.test(erro.message));
  assert.equal(JSON.parse(await readFile(path.join(pasta, ARQUIVO_DA_TRAVA), "utf8")).pid, 777);
});

test("a guarda apagada por fora durante a tomada não esconde o motivo da recusa", async () => {
  const pasta = await novaPasta();
  await travarExecucao(pasta, { pid: 777 });
  let consultas = 0;
  const reviveNaSegunda = () => {
    consultas += 1;
    if (consultas === 1) return false;
    rmSync(path.join(pasta, `${ARQUIVO_DA_TRAVA}.tomada`));
    return true;
  };
  await assert.rejects(travarExecucao(pasta, { processoVivo: reviveNaSegunda }), (erro) => erro instanceof ErroDeExecucao && /777/.test(erro.message));
});
