import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { planoParaTeste } from "../plano/planoParaTeste.mjs";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { ARQUIVO_DO_PLANO, gravarPlano } from "./gravarPlano.mjs";

let raiz;
before(async () => { raiz = await mkdtemp(path.join(tmpdir(), "alma-gravar-plano-")); });
after(() => rm(raiz, { recursive: true, force: true, maxRetries: 3 }));

test("grava <pasta>/plano.json criando a pasta, sem deixar temporário", async () => {
  const pasta = path.join(raiz, "nova", "exec-1");
  const plano = planoParaTeste();
  const destino = await gravarPlano(pasta, plano);
  assert.equal(destino, path.join(pasta, ARQUIVO_DO_PLANO));
  assert.deepEqual(await readdir(pasta), [ARQUIVO_DO_PLANO]);
  assert.deepEqual(JSON.parse(await readFile(destino, "utf8")), plano);
});

test("recusa pasta vazia e plano que não é objeto, nomeando o plano", async () => {
  await assert.rejects(gravarPlano("", planoParaTeste()), (e) => e instanceof ErroDeExecucao && /pasta inválida/.test(e.message));
  for (const invalido of [null, [], "texto", undefined]) {
    await assert.rejects(gravarPlano(raiz, invalido), (e) => e instanceof ErroDeExecucao && /plano inválido/.test(e.message));
  }
});
