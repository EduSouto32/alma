import assert from "node:assert/strict";
import { test } from "node:test";
import { AdapterTimeoutError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { parseOutput } from "./parseOutput.mjs";

const contexto = { registro: "r.log", prazoEmMs: 1000 };
const saida = (structured_output, mudancas = {}) => ({ codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output }), ...mudancas });

test("devolve o structured_output válido", () => {
  const resposta = { status: "PRONTO", resumo: "feito", pendente: "" };
  assert.deepEqual(parseOutput(saida(resposta), contexto), resposta);
});

test("aceita os três status", () => {
  for (const status of ["PRONTO", "BLOQUEADO", "FALTA_CONTEXTO"]) {
    assert.equal(parseOutput(saida({ status, resumo: "r", pendente: "p" }), contexto).status, status);
  }
});

test("prazo esgotado vira AdapterTimeoutError, mesmo com código e stdout", () => {
  assert.throws(() => parseOutput(saida({}, { prazoEsgotado: true, codigo: null }), contexto), (e) => e instanceof AdapterTimeoutError && e.prazoEmMs === 1000 && e.registro === "r.log");
});

test("código diferente de zero vira AdapterOutputError com o código", () => {
  assert.throws(() => parseOutput({ codigo: 3, stdout: "", prazoEsgotado: false }, contexto), (e) => e instanceof AdapterOutputError && e.codigo === 3);
  assert.throws(() => parseOutput({ codigo: null, stdout: "", prazoEsgotado: false }, contexto), AdapterOutputError);
});

test("saída que não é JSON, vazia ou truncada vira AdapterResponseError", () => {
  for (const stdout of ["", "não é json", '{"structured_output": {"status": "PRO']) {
    assert.throws(() => parseOutput({ codigo: 0, stdout, prazoEsgotado: false }, contexto), AdapterResponseError);
  }
});

test("JSON sem structured_output, ou com ele nulo, texto ou lista, é erro de resposta", () => {
  for (const stdout of ["{}", "null", "[]", '{"structured_output": null}', '{"structured_output": "x"}', '{"structured_output": []}']) {
    assert.throws(() => parseOutput({ codigo: 0, stdout, prazoEsgotado: false }, contexto), /structured_output/);
  }
});

test("status fora do esquema e campos que não são texto são erro de resposta", () => {
  assert.throws(() => parseOutput(saida({ status: "OK", resumo: "r", pendente: "" }), contexto), /status inválido/);
  assert.throws(() => parseOutput(saida({ status: "PRONTO", resumo: 1, pendente: "" }), contexto), AdapterResponseError);
  assert.throws(() => parseOutput(saida({ status: "PRONTO", resumo: "r" }), contexto), AdapterResponseError);
});
