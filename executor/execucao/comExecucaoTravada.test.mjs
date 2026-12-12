import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { comExecucaoTravada } from "./comExecucaoTravada.mjs";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { ARQUIVO_DA_TRAVA } from "./travarExecucao.mjs";

let pasta;
before(async () => { pasta = await mkdtemp(path.join(tmpdir(), "com-trava-")); });
after(() => rm(pasta, { recursive: true, force: true }));

test("segura a trava durante o passo, solta no fim e devolve o resultado", async () => {
  const trava = path.join(pasta, ARQUIVO_DA_TRAVA);
  const resultado = await comExecucaoTravada(pasta, async () => {
    assert.equal(existsSync(trava), true);
    return 42;
  });
  assert.equal(resultado, 42);
  assert.equal(existsSync(trava), false);
});

test("o erro do passo sobe e a trava é solta mesmo assim", async () => {
  await assert.rejects(comExecucaoTravada(pasta, async () => { throw new RangeError("deu ruim"); }), RangeError);
  assert.equal(existsSync(path.join(pasta, ARQUIVO_DA_TRAVA)), false);
});

test("trava de processo vivo recusa e o passo não roda", async () => {
  const trava = path.join(pasta, ARQUIVO_DA_TRAVA);
  await writeFile(trava, JSON.stringify({ pid: process.pid, instante: new Date().toISOString(), token: "outro" }));
  let rodou = false;
  await assert.rejects(comExecucaoTravada(pasta, async () => { rodou = true; }), ErroDeExecucao);
  assert.equal(rodou, false);
  await rm(trava);
});

/** Troca o arquivo da trava por uma pasta: soltar a trava passa a falhar (EISDIR). */
async function estragarATrava() {
  const trava = path.join(pasta, ARQUIVO_DA_TRAVA);
  await rm(trava);
  await mkdir(trava);
  return trava;
}

test("falha ao soltar a trava vira aviso e o resultado do passo continua o mesmo", async () => {
  const avisos = [];
  let trava;
  const resultado = await comExecucaoTravada(pasta, async () => { trava = await estragarATrava(); return 7; }, (linha) => avisos.push(linha));
  assert.equal(resultado, 7);
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /não deu para soltar a trava/);
  await rm(trava, { recursive: true });
});

test("falha ao soltar a trava vira aviso e o erro do passo continua o original", async () => {
  const avisos = [];
  let trava;
  await assert.rejects(
    comExecucaoTravada(pasta, async () => { trava = await estragarATrava(); throw new RangeError("original"); }, (linha) => avisos.push(linha)),
    (erro) => erro instanceof RangeError && erro.message === "original",
  );
  assert.equal(avisos.length, 1);
  await rm(trava, { recursive: true });
});

test("execução que não existe é recusada com o nome e a pasta, sem rodar o passo nem criar nada", async () => {
  const ausente = path.join(pasta, "nao-existe");
  let rodou = false;
  await assert.rejects(
    comExecucaoTravada(ausente, async () => { rodou = true; }),
    (erro) => erro instanceof ErroDeExecucao && erro.message === `a execução nao-existe não existe em ${pasta}`,
  );
  assert.equal(rodou, false);
  assert.equal(existsSync(ausente), false);
});
