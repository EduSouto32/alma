import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { ErroDeRegistroDentroDaPastaDoAdaptador, ErroDeSaidaDoAdaptador } from "../shared/errosDoAdaptador.mjs";
import { comTerminal } from "./agenteDoClaudeParaTeste.mjs";
import { rodarClaudeComEsquema } from "./rodarClaudeComEsquema.mjs";

const raiz = path.resolve("raiz");
const pasta = path.join(raiz, "parte");
const registro = path.join(raiz, "registro.log");
const esquema = { type: "object" };
const pedido = { agente: comTerminal(), prompt: "Revise isto.", esquema, check: "npm test", caminhoDoPadrao: "C:/alma/CLAUDE.md" };
const sucesso = { codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output: { veredito: "ok" }, total_cost_usd: 0.5 }) };

function executorFalso(saida) {
  const chamadas = [];
  return { chamadas, executar: async (p) => { chamadas.push(p); return saida; } };
}

test("manda o prompt pelo stdin, roda na pasta e devolve o structured_output sem validá-lo", async () => {
  const { executar, chamadas } = executorFalso(sucesso);
  const resultado = await rodarClaudeComEsquema(pedido, { pasta, registro, prazoEmMs: 77, executarProcesso: executar });
  assert.deepEqual(resultado, { structuredOutput: { veredito: "ok" }, permissionDenials: [], custoEmUsd: 0.5 });
  const [chamada] = chamadas;
  assert.equal(chamada.comando, "claude");
  assert.equal(chamada.entrada, "Revise isto.");
  assert.equal(chamada.cwd, pasta);
  assert.equal(chamada.registro, registro);
  assert.equal(chamada.prazoEmMs, 77);
  assert.ok(!chamada.argumentos.includes("Revise isto."));
  assert.deepEqual(JSON.parse(chamada.argumentos[chamada.argumentos.indexOf("--json-schema") + 1]), esquema);
});

test("prompt enorme não conta na linha de comando: vai pelo stdin inteiro", async () => {
  const { executar, chamadas } = executorFalso(sucesso);
  const prompt = "x".repeat(500_000);
  await rodarClaudeComEsquema({ ...pedido, prompt }, { pasta, registro, executarProcesso: executar });
  assert.equal(chamadas[0].entrada.length, 500_000);
});

test("passa o sinal e o comando dados", async () => {
  const { executar, chamadas } = executorFalso(sucesso);
  const sinal = new AbortController().signal;
  await rodarClaudeComEsquema(pedido, { pasta, registro, comando: "claude.exe", sinal, executarProcesso: executar });
  assert.equal(chamadas[0].comando, "claude.exe");
  assert.equal(chamadas[0].sinal, sinal);
});

test("registro dentro da pasta é erro, sem rodar o processo", async () => {
  const { executar, chamadas } = executorFalso(sucesso);
  await assert.rejects(rodarClaudeComEsquema(pedido, { pasta, registro: path.join(pasta, "r.log"), executarProcesso: executar }), ErroDeRegistroDentroDaPastaDoAdaptador);
  assert.equal(chamadas.length, 0);
});

test("erro da saída sobe tipado", async () => {
  const { executar } = executorFalso({ codigo: 2, prazoEsgotado: false, stdout: "" });
  await assert.rejects(rodarClaudeComEsquema(pedido, { pasta, registro, executarProcesso: executar }), ErroDeSaidaDoAdaptador);
});
