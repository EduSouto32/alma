import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { AdapterRecordInsideFolderError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { withTerminal } from "./claudeAgentForTest.mjs";
import { runClaudeWithSchema } from "./runClaudeWithSchema.mjs";

const root = path.resolve("raiz");
const folder = path.join(root, "parte");
const registro = path.join(root, "registro.log");
const schema = { type: "object" };
const request = { agente: withTerminal(), prompt: "Review this.", esquema: schema, check: "npm test", caminhoDoPadrao: "C:/soul-agents/CLAUDE.md" };
const success = { codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output: { veredito: "ok" }, total_cost_usd: 0.5 }) };

function fakeExecutor(output) {
  const chamadas = [];
  return { chamadas, executar: async (p) => { chamadas.push(p); return output; } };
}

test("sends the prompt through stdin, runs in the folder and returns the structured_output without validating it", async () => {
  const { executar, chamadas } = fakeExecutor(success);
  const result = await runClaudeWithSchema(request, { pasta: folder, registro, prazoEmMs: 77, executarProcesso: executar });
  assert.deepEqual(result, { structuredOutput: { veredito: "ok" }, permissionDenials: [], custoEmUsd: 0.5 });
  const [call] = chamadas;
  assert.equal(call.comando, "claude");
  assert.equal(call.entrada, "Review this.");
  assert.equal(call.cwd, folder);
  assert.equal(call.registro, registro);
  assert.equal(call.prazoEmMs, 77);
  assert.ok(!call.argumentos.includes("Review this."));
  assert.deepEqual(JSON.parse(call.argumentos[call.argumentos.indexOf("--json-schema") + 1]), schema);
});

test("a huge prompt does not count on the command line: it goes through stdin whole", async () => {
  const { executar, chamadas } = fakeExecutor(success);
  const prompt = "x".repeat(500_000);
  await runClaudeWithSchema({ ...request, prompt }, { pasta: folder, registro, executarProcesso: executar });
  assert.equal(chamadas[0].entrada.length, 500_000);
});

test("passes the given signal and command", async () => {
  const { executar, chamadas } = fakeExecutor(success);
  const sinal = new AbortController().signal;
  await runClaudeWithSchema(request, { pasta: folder, registro, comando: "claude.exe", sinal, executarProcesso: executar });
  assert.equal(chamadas[0].comando, "claude.exe");
  assert.equal(chamadas[0].sinal, sinal);
});

test("a log inside the folder is an error, without running the process", async () => {
  const { executar, chamadas } = fakeExecutor(success);
  await assert.rejects(runClaudeWithSchema(request, { pasta: folder, registro: path.join(folder, "r.log"), executarProcesso: executar }), AdapterRecordInsideFolderError);
  assert.equal(chamadas.length, 0);
});

test("an output error surfaces typed", async () => {
  const { executar } = fakeExecutor({ codigo: 2, prazoEsgotado: false, stdout: "" });
  await assert.rejects(runClaudeWithSchema(request, { pasta: folder, registro, executarProcesso: executar }), AdapterOutputError);
});
