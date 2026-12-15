import assert from "node:assert/strict";
import { test } from "node:test";
import { AdapterTimeoutError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { ClaudeFailureError } from "./claudeErrors.mjs";
import { parseClaudeOutput } from "./parseClaudeOutput.mjs";

const contexto = { registro: "r.log", prazoEmMs: 1000 };
const saida = (documento, trocas = {}) => ({ codigo: 0, prazoEsgotado: false, stdout: typeof documento === "string" ? documento : JSON.stringify(documento), ...trocas });

test("devolve o structured_output, as negações de permissão e o custo", () => {
  const negacao = { tool_name: "Bash" };
  const resultado = parseClaudeOutput(
    saida({ is_error: false, structured_output: { a: 1 }, permission_denials: [negacao], total_cost_usd: 0.12 }), contexto,
  );
  assert.deepEqual(resultado, { structuredOutput: { a: 1 }, permissionDenials: [negacao], custoEmUsd: 0.12 });
});

test("sem permission_denials nem custo: lista vazia e custo nulo", () => {
  assert.deepEqual(parseClaudeOutput(saida({ structured_output: {} }), contexto), { structuredOutput: {}, permissionDenials: [], custoEmUsd: null });
});

test("prazo esgotado vence tudo", () => {
  assert.throws(() => parseClaudeOutput(saida({}, { prazoEsgotado: true, codigo: null }), contexto), (e) => e instanceof AdapterTimeoutError && e.cli === "claude" && e.prazoEmMs === 1000);
});

test("is_error vira ClaudeFailureError com o subtype, mesmo com código zero ou não zero", () => {
  for (const codigo of [0, 1]) {
    assert.throws(
      () => parseClaudeOutput(saida({ is_error: true, subtype: "error_max_turns" }, { codigo }), contexto),
      (e) => e instanceof ClaudeFailureError && e.subtype === "error_max_turns" && /error_max_turns/.test(e.message),
    );
  }
});

test("código diferente de zero sem JSON de erro é AdapterOutputError", () => {
  assert.throws(() => parseClaudeOutput(saida("", { codigo: 3 }), contexto), (e) => e instanceof AdapterOutputError && e.codigo === 3);
  assert.throws(() => parseClaudeOutput(saida("", { codigo: null }), contexto), AdapterOutputError);
});

test("stdout vazio, truncado, lista ou texto vira AdapterResponseError", () => {
  for (const stdout of ["", '{"structured_output": {', "[]", "42", "lixo"]) {
    assert.throws(() => parseClaudeOutput(saida(stdout), contexto), AdapterResponseError, stdout);
  }
});

test("sem structured_output, ou com ele nulo, lista ou texto, é AdapterResponseError", () => {
  for (const documento of [{}, { structured_output: null }, { structured_output: [] }, { structured_output: "x" }]) {
    assert.throws(() => parseClaudeOutput(saida(documento), contexto), (e) => e instanceof AdapterResponseError && /structured_output/.test(e.message));
  }
});
