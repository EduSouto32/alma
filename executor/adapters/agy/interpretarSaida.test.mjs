import assert from "node:assert/strict";
import { test } from "node:test";
import { ErroDePrazoDoAdaptador, ErroDeRespostaDoAdaptador, ErroDeSaidaDoAdaptador } from "../shared/errosDoAdaptador.mjs";
import { interpretarSaida } from "./interpretarSaida.mjs";

const contexto = { registro: "r.log", prazoEmMs: 1000 };
const saida = (structured_output, mudancas = {}) => ({ codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output }), ...mudancas });

test("devolve o structured_output válido", () => {
  const resposta = { status: "PRONTO", resumo: "feito", pendente: "" };
  assert.deepEqual(interpretarSaida(saida(resposta), contexto), resposta);
});

test("aceita os três status", () => {
  for (const status of ["PRONTO", "BLOQUEADO", "FALTA_CONTEXTO"]) {
    assert.equal(interpretarSaida(saida({ status, resumo: "r", pendente: "p" }), contexto).status, status);
  }
});

test("prazo esgotado vira ErroDePrazoDoAdaptador, mesmo com código e stdout", () => {
  assert.throws(() => interpretarSaida(saida({}, { prazoEsgotado: true, codigo: null }), contexto), (e) => e instanceof ErroDePrazoDoAdaptador && e.prazoEmMs === 1000 && e.registro === "r.log");
});

test("código diferente de zero vira ErroDeSaidaDoAdaptador com o código", () => {
  assert.throws(() => interpretarSaida({ codigo: 3, stdout: "", prazoEsgotado: false }, contexto), (e) => e instanceof ErroDeSaidaDoAdaptador && e.codigo === 3);
  assert.throws(() => interpretarSaida({ codigo: null, stdout: "", prazoEsgotado: false }, contexto), ErroDeSaidaDoAdaptador);
});

test("saída que não é JSON, vazia ou truncada vira ErroDeRespostaDoAdaptador", () => {
  for (const stdout of ["", "não é json", '{"structured_output": {"status": "PRO']) {
    assert.throws(() => interpretarSaida({ codigo: 0, stdout, prazoEsgotado: false }, contexto), ErroDeRespostaDoAdaptador);
  }
});

test("JSON sem structured_output, ou com ele nulo, texto ou lista, é erro de resposta", () => {
  for (const stdout of ["{}", "null", "[]", '{"structured_output": null}', '{"structured_output": "x"}', '{"structured_output": []}']) {
    assert.throws(() => interpretarSaida({ codigo: 0, stdout, prazoEsgotado: false }, contexto), /structured_output/);
  }
});

test("status fora do esquema e campos que não são texto são erro de resposta", () => {
  assert.throws(() => interpretarSaida(saida({ status: "OK", resumo: "r", pendente: "" }), contexto), /status inválido/);
  assert.throws(() => interpretarSaida(saida({ status: "PRONTO", resumo: 1, pendente: "" }), contexto), ErroDeRespostaDoAdaptador);
  assert.throws(() => interpretarSaida(saida({ status: "PRONTO", resumo: "r" }), contexto), ErroDeRespostaDoAdaptador);
});
