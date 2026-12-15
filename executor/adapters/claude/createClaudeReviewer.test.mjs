import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { AdapterResponseError } from "../shared/adapterErrors.mjs";
import { readOnly } from "./claudeAgentForTest.mjs";
import { createClaudeReviewer } from "./createClaudeReviewer.mjs";
import { REVIEW_SCHEMA } from "./reviewSchema.mjs";
import { ClaudeFailureError } from "./claudeErrors.mjs";

const root = path.resolve("raiz");
const options = { pasta: path.join(root, "parte"), registro: path.join(root, "r.log") };
const request = { parte: { tarefa: "T", pronto: "P", arquivos: ["a/"] }, diff: "+x", modo: "normal" };
const finding = { arquivo: "a.js", linha: 2, defeito: "d", correcao: "c", bloqueia: true };
const outputWith = (structured_output) => ({ codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output }) });

function fakeExecutor(output) {
  const chamadas = [];
  return { chamadas, executar: async (p) => { chamadas.push(p); return output; } };
}
const reviewer = () => createClaudeReviewer({ agente: readOnly(), caminhoDoPadrao: "C:/soul-agents/CLAUDE.md" });

test("returns the verdict, the findings and the unchecked part; the prompt goes through stdin and the schema is the review one", async () => {
  const response = { veredito: "FALHOU", achados: [finding], naoConferido: "performance" };
  const { executar, chamadas } = fakeExecutor(outputWith(response));
  const result = await reviewer()(request, { ...options, executarProcesso: executar });
  assert.deepEqual(result, response);
  assert.match(chamadas[0].entrada, /Mode: normal/);
  const args = chamadas[0].argumentos;
  assert.deepEqual(JSON.parse(args[args.indexOf("--json-schema") + 1]), REVIEW_SCHEMA);
  assert.ok(!args.some((a) => /^Bash/.test(a)), "the reviewer has no terminal");
});

test("PASSOU with observations is accepted; PASSOU with a blocking finding, FALHOU without any blocking one and line 0 are typed errors", async () => {
  const observation = { ...finding, bloqueia: false };
  const { executar } = fakeExecutor(outputWith({ veredito: "PASSOU", achados: [observation], naoConferido: "" }));
  assert.equal((await reviewer()(request, { ...options, executarProcesso: executar })).veredito, "PASSOU");
  for (const response of [
    { veredito: "PASSOU", achados: [finding], naoConferido: "" },
    { veredito: "FALHOU", achados: [observation], naoConferido: "" },
    { veredito: "FALHOU", achados: [{ ...finding, linha: 0 }], naoConferido: "" },
  ]) {
    await assert.rejects(reviewer()(request, { ...options, executarProcesso: fakeExecutor(outputWith(response)).executar }), AdapterResponseError);
  }
});

test("long texts and texts with line breaks come out normalized", async () => {
  const response = { veredito: "FALHOU", achados: [{ ...finding, defeito: "a\nb", correcao: "c".repeat(5_000) }], naoConferido: "" };
  const { executar } = fakeExecutor(outputWith(response));
  const { achados } = await reviewer()(request, { ...options, executarProcesso: executar });
  assert.equal(achados[0].defeito, "a b");
  assert.equal(achados[0].correcao.length, 1_000);
});

test("FALHOU without a finding and a response outside the format are AdapterResponseError", async () => {
  for (const response of [{ veredito: "FALHOU", achados: [], naoConferido: "" }, { veredito: "TALVEZ", achados: [], naoConferido: "" }, {}]) {
    const { executar } = fakeExecutor(outputWith(response));
    await assert.rejects(reviewer()(request, { ...options, executarProcesso: executar }), (e) => e instanceof AdapterResponseError && e.cli === "claude");
  }
});

test("is_error surfaces typed", async () => {
  const { executar } = fakeExecutor({ codigo: 1, prazoEsgotado: false, stdout: '{"is_error":true,"subtype":"error_max_turns"}' });
  await assert.rejects(reviewer()(request, { ...options, executarProcesso: executar }), ClaudeFailureError);
});

test("an unknown mode is an error before running the process", async () => {
  const { executar, chamadas } = fakeExecutor(outputWith({}));
  await assert.rejects(reviewer()({ ...request, modo: "x" }, { ...options, executarProcesso: executar }), /unknown review mode/);
  assert.equal(chamadas.length, 0);
});
