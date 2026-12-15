import assert from "node:assert/strict";
import { test } from "node:test";
import { ErroDePrazoDoAdaptador, ErroDeRespostaDoAdaptador, ErroDeSaidaDoAdaptador } from "../shared/errosDoAdaptador.mjs";
import { ErroDeFalhaDoClaude } from "./errosDoClaude.mjs";
import { interpretarSaidaDoClaude } from "./interpretarSaidaDoClaude.mjs";

const contexto = { registro: "r.log", prazoEmMs: 1000 };
const saida = (documento, trocas = {}) => ({ codigo: 0, prazoEsgotado: false, stdout: typeof documento === "string" ? documento : JSON.stringify(documento), ...trocas });

test("devolve o structured_output, as negações de permissão e o custo", () => {
  const negacao = { tool_name: "Bash" };
  const resultado = interpretarSaidaDoClaude(
    saida({ is_error: false, structured_output: { a: 1 }, permission_denials: [negacao], total_cost_usd: 0.12 }), contexto,
  );
  assert.deepEqual(resultado, { structuredOutput: { a: 1 }, permissionDenials: [negacao], custoEmUsd: 0.12 });
});

test("sem permission_denials nem custo: lista vazia e custo nulo", () => {
  assert.deepEqual(interpretarSaidaDoClaude(saida({ structured_output: {} }), contexto), { structuredOutput: {}, permissionDenials: [], custoEmUsd: null });
});

test("prazo esgotado vence tudo", () => {
  assert.throws(() => interpretarSaidaDoClaude(saida({}, { prazoEsgotado: true, codigo: null }), contexto), (e) => e instanceof ErroDePrazoDoAdaptador && e.cli === "claude" && e.prazoEmMs === 1000);
});

test("is_error vira ErroDeFalhaDoClaude com o subtype, mesmo com código zero ou não zero", () => {
  for (const codigo of [0, 1]) {
    assert.throws(
      () => interpretarSaidaDoClaude(saida({ is_error: true, subtype: "error_max_turns" }, { codigo }), contexto),
      (e) => e instanceof ErroDeFalhaDoClaude && e.subtype === "error_max_turns" && /error_max_turns/.test(e.message),
    );
  }
});

test("código diferente de zero sem JSON de erro é ErroDeSaidaDoAdaptador", () => {
  assert.throws(() => interpretarSaidaDoClaude(saida("", { codigo: 3 }), contexto), (e) => e instanceof ErroDeSaidaDoAdaptador && e.codigo === 3);
  assert.throws(() => interpretarSaidaDoClaude(saida("", { codigo: null }), contexto), ErroDeSaidaDoAdaptador);
});

test("stdout vazio, truncado, lista ou texto vira ErroDeRespostaDoAdaptador", () => {
  for (const stdout of ["", '{"structured_output": {', "[]", "42", "lixo"]) {
    assert.throws(() => interpretarSaidaDoClaude(saida(stdout), contexto), ErroDeRespostaDoAdaptador, stdout);
  }
});

test("sem structured_output, ou com ele nulo, lista ou texto, é ErroDeRespostaDoAdaptador", () => {
  for (const documento of [{}, { structured_output: null }, { structured_output: [] }, { structured_output: "x" }]) {
    assert.throws(() => interpretarSaidaDoClaude(saida(documento), contexto), (e) => e instanceof ErroDeRespostaDoAdaptador && /structured_output/.test(e.message));
  }
});
