import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { lerPlanoGuardado } from "./lerPlanoGuardado.mjs";
import { parteQueEscreve, parteQueLe, planoDeTeste } from "./execucaoParaTeste.mjs";

let pasta;
before(async () => { pasta = await mkdtemp(path.join(tmpdir(), "plano-guardado-")); });
after(() => rm(pasta, { recursive: true, force: true }));

const partes = [parteQueEscreve("a"), parteQueLe("b")];
const registroDe = (plano) => ({
  id: "x", objetivo: plano.objetivo, check: plano.check,
  partes: plano.partes.map((parte) => ({ id: parte.id, papel: parte.papel })),
});
const guardar = (plano) => writeFile(path.join(pasta, "plano.json"), JSON.stringify(plano));
const recusa = (promessa, texto) => assert.rejects(promessa, (erro) => erro instanceof ErroDeExecucao && texto.test(erro.message));

test("devolve o plano e as ondas quando bate com o registro", async () => {
  const plano = planoDeTeste(partes);
  await guardar(plano);
  const lido = await lerPlanoGuardado(pasta, registroDe(plano));
  assert.deepEqual(lido.plano, plano);
  assert.deepEqual(lido.ondas, [["a", "b"]]);
});

test("recusa quando não há plano.json", async () => {
  const vazia = await mkdtemp(path.join(tmpdir(), "sem-plano-"));
  await recusa(lerPlanoGuardado(vazia, registroDe(planoDeTeste(partes))), /não tem plano\.json/);
  await rm(vazia, { recursive: true });
});

test("recusa plano guardado inválido", async () => {
  await writeFile(path.join(pasta, "plano.json"), "{ quebrado");
  await recusa(lerPlanoGuardado(pasta, registroDe(planoDeTeste(partes))), /é inválido/);
});

test("recusa quando objetivo ou check divergem do registro", async () => {
  const plano = planoDeTeste(partes);
  await guardar({ ...plano, objetivo: "Outro." });
  await recusa(lerPlanoGuardado(pasta, registroDe(plano)), /o objetivo é outro/);
  await guardar({ ...plano, check: "node outro.mjs" });
  await recusa(lerPlanoGuardado(pasta, registroDe(plano)), /o check é outro/);
});

test("recusa quando ids ou papéis divergem do registro", async () => {
  const plano = planoDeTeste(partes);
  await guardar(plano);
  const registro = registroDe(plano);
  await recusa(lerPlanoGuardado(pasta, { ...registro, partes: [registro.partes[0]] }), /b só está no plano/);
  await recusa(lerPlanoGuardado(pasta, { ...registro, partes: [...registro.partes, { id: "z", papel: "explorar" }] }), /z só está no registro/);
  await recusa(lerPlanoGuardado(pasta, { ...registro, partes: [registro.partes[0], { id: "b", papel: "mecanico" }] }), /b tem o papel explorar no plano e mecanico no registro/);
});
