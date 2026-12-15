import assert from "node:assert/strict";
import { test } from "node:test";
import { AdapterTimeoutError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { parseOutput } from "./parseOutput.mjs";

const context = { registro: "r.log", prazoEmMs: 1000 };
const output = (structured_output, changes = {}) => ({ codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output }), ...changes });

test("returns the valid structured_output", () => {
  const response = { status: "PRONTO", resumo: "done", pendente: "" };
  assert.deepEqual(parseOutput(output(response), context), response);
});

test("accepts the three statuses", () => {
  for (const status of ["PRONTO", "BLOQUEADO", "FALTA_CONTEXTO"]) {
    assert.equal(parseOutput(output({ status, resumo: "r", pendente: "p" }), context).status, status);
  }
});

test("an exhausted deadline becomes an AdapterTimeoutError, even with a code and stdout", () => {
  assert.throws(() => parseOutput(output({}, { prazoEsgotado: true, codigo: null }), context), (e) => e instanceof AdapterTimeoutError && e.prazoEmMs === 1000 && e.registro === "r.log");
});

test("a non-zero exit code becomes an AdapterOutputError with the code", () => {
  assert.throws(() => parseOutput({ codigo: 3, stdout: "", prazoEsgotado: false }, context), (e) => e instanceof AdapterOutputError && e.codigo === 3);
  assert.throws(() => parseOutput({ codigo: null, stdout: "", prazoEsgotado: false }, context), AdapterOutputError);
});

test("output that is not JSON, empty or truncated becomes an AdapterResponseError", () => {
  for (const stdout of ["", "not json", '{"structured_output": {"status": "PRO']) {
    assert.throws(() => parseOutput({ codigo: 0, stdout, prazoEsgotado: false }, context), AdapterResponseError);
  }
});

test("JSON without structured_output, or with it null, text or a list, is a response error", () => {
  for (const stdout of ["{}", "null", "[]", '{"structured_output": null}', '{"structured_output": "x"}', '{"structured_output": []}']) {
    assert.throws(() => parseOutput({ codigo: 0, stdout, prazoEsgotado: false }, context), /structured_output/);
  }
});

test("a status outside the schema and fields that are not text are response errors", () => {
  assert.throws(() => parseOutput(output({ status: "OK", resumo: "r", pendente: "" }), context), /invalid status/);
  assert.throws(() => parseOutput(output({ status: "PRONTO", resumo: 1, pendente: "" }), context), AdapterResponseError);
  assert.throws(() => parseOutput(output({ status: "PRONTO", resumo: "r" }), context), AdapterResponseError);
});
