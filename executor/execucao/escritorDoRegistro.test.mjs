import assert from "node:assert/strict";
import { test } from "node:test";
import { planoParaTeste, parteParaTeste } from "../plano/planoParaTeste.mjs";
import { criarEscritorDoRegistro } from "./escritorDoRegistro.mjs";
import { criarRegistroDaExecucao } from "./registroDaExecucao.mjs";

const registroInicial = () =>
  criarRegistroDaExecucao({
    id: "20260105-030409-a1b2",
    plano: planoParaTeste([parteParaTeste("a"), parteParaTeste("b")]),
    base: "abc",
    inicio: "2026-01-05T03:04:09Z",
  });
const agora = () => new Date("2026-01-05T03:05:00Z");
const semEspera = async () => {};

function escritorComGravador(gravar, opcoes = {}) {
  return criarEscritorDoRegistro({ pasta: "pasta", registro: registroInicial(), agora, gravar, esperar: semEspera, ...opcoes });
}

test("mudarParte aplica a transição, grava o registro novo e o devolve em registro()", async () => {
  const gravados = [];
  const escritor = escritorComGravador(async (pasta, registro) => { gravados.push([pasta, registro]); });
  const depois = await escritor.mudarParte("a", "rodando", { log: "a.log" });
  assert.equal(depois.partes[0].estado, "rodando");
  assert.equal(escritor.registro(), depois);
  assert.deepEqual(gravados, [["pasta", depois]]);
});

test("acrescentar põe campos novos no registro sem mexer nas partes", async () => {
  const escritor = escritorComGravador(async () => {});
  const depois = await escritor.acrescentar({ situacao: "concluida" });
  assert.equal(depois.situacao, "concluida");
  assert.equal(depois.partes.length, 2);
});

test("gravações pedidas juntas acontecem uma por vez, na ordem pedida", async () => {
  const eventos = [];
  let simultaneas = 0;
  let maximo = 0;
  const gravar = async (_pasta, registro) => {
    maximo = Math.max(maximo, ++simultaneas);
    eventos.push(registro.partes.map((parte) => parte.estado).join());
    await new Promise((resolve) => setTimeout(resolve, 20));
    simultaneas--;
  };
  const escritor = escritorComGravador(gravar);
  await Promise.all([escritor.mudarParte("a", "rodando"), escritor.mudarParte("b", "rodando"), escritor.mudarParte("a", "pronta")]);
  assert.equal(maximo, 1);
  assert.deepEqual(eventos, ["rodando,pendente", "rodando,rodando", "pronta,rodando"]);
});

test("a gravação que falha é tentada de novo e vale quando passa", async () => {
  let chamadas = 0;
  const escritor = escritorComGravador(async () => { if (++chamadas < 3) throw new Error("travado"); });
  await escritor.mudarParte("a", "rodando");
  assert.equal(chamadas, 3);
  assert.equal(escritor.registro().partes[0].estado, "rodando");
});

test("sem sucesso nas tentativas, o erro sobe e a memória fica no último registro gravado", async () => {
  let chamadas = 0;
  const escritor = escritorComGravador(async () => { chamadas++; throw new Error("disco cheio"); }, { tentativas: 2 });
  const antes = escritor.registro();
  await assert.rejects(escritor.mudarParte("a", "rodando"), /disco cheio/);
  assert.equal(chamadas, 2);
  assert.equal(escritor.registro(), antes);
});

test("uma gravação que falhou não trava as seguintes na fila", async () => {
  let falhar = true;
  const escritor = escritorComGravador(async () => { if (falhar) throw new Error("falhou"); }, { tentativas: 1 });
  await assert.rejects(escritor.mudarParte("a", "rodando"));
  falhar = false;
  await escritor.mudarParte("a", "rodando");
  assert.equal(escritor.registro().partes[0].estado, "rodando");
});

test("transição inválida sobe sem gravar nada", async () => {
  const escritor = escritorComGravador(async () => assert.fail("não deveria gravar"));
  await assert.rejects(escritor.mudarParte("a", "pronta"), /transição de estado inválida/);
});

test("anotarEspera grava o motivo na parte pendente e a mantém pendente", async () => {
  const gravados = [];
  const escritor = escritorComGravador(async (pasta, registro) => { gravados.push(registro); });
  const depois = await escritor.anotarEspera("a", "Gemini no limite da cota");
  assert.deepEqual([depois.partes[0].estado, depois.partes[0].resumo, depois.partes[0].tentativas], ["pendente", "Gemini no limite da cota", 0]);
  assert.equal(gravados.length, 1);
});

test("mudarParte repassa worktree e sha para o registro", async () => {
  const escritor = escritorComGravador(async () => {});
  const worktree = { pasta: "p", branch: "alma/e/a", base: "abc", tentativa: 2 };
  await escritor.mudarParte("a", "rodando", { log: "a.log", worktree });
  const depois = await escritor.mudarParte("a", "aguardando-revisao", { sha: "def" });
  assert.deepEqual([depois.partes[0].worktree, depois.partes[0].sha], [worktree, "def"]);
});

test("mudarParte repassa executor e motivoDaTroca para o registro", async () => {
  const escritor = escritorComGravador(async () => {});
  await escritor.mudarParte("a", "rodando", { executor: "implementador", motivoDaTroca: "gemini no limite da cota" });
  const depois = await escritor.mudarParte("a", "pronta");
  assert.deepEqual([depois.partes[0].executor, depois.partes[0].motivoDaTroca], ["implementador", "gemini no limite da cota"]);
});
