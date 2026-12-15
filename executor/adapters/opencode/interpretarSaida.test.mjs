import assert from "node:assert/strict";
import { test } from "node:test";
import { ErroDePrazoDoAdaptador, ErroDeRespostaDoAdaptador, ErroDeSaidaDoAdaptador } from "../shared/errosDoAdaptador.mjs";
import { interpretarSaida } from "./interpretarSaida.mjs";

const contexto = { registro: "r.log", prazoEmMs: 1000 };
const linhaDeTexto = (text) => JSON.stringify({ type: "text", part: { text } });
const saidaDeEventos = (eventos, mudancas = {}) => ({
  codigo: 0,
  prazoEsgotado: false,
  stdout: eventos.map((e) => (typeof e === "string" ? e : JSON.stringify(e))).join("\n"),
  ...mudancas,
});

test("lê o part.text do último evento type text, ignorando eventos anteriores e posteriores de outros tipos", () => {
  const resposta = { status: "PRONTO", resumo: "encontrado em src/a.mjs:10", pendente: "" };
  const saida = saidaDeEventos([
    { type: "step_start", part: {} },
    { type: "text", part: { text: "vou verificar os arquivos primeiro" } },
    { type: "tool_use", part: { tool: "read" } },
    { type: "text", part: { text: JSON.stringify(resposta) } },
    { type: "step_finish", part: { reason: "stop" } },
  ]);
  assert.deepEqual(interpretarSaida(saida, contexto), resposta);
});

test("aceita os três status do esquema", () => {
  for (const status of ["PRONTO", "BLOQUEADO", "FALTA_CONTEXTO"]) {
    const saida = saidaDeEventos([linhaDeTexto(JSON.stringify({ status, resumo: "r", pendente: "p" }))]);
    assert.equal(interpretarSaida(saida, contexto).status, status);
  }
});

test("aceita o JSON dentro de cerca de código (com json, sem linguagem, CRLF e crases dentro do resumo)", () => {
  const resposta = { status: "PRONTO", resumo: "veja ```trecho``` em a.mjs:1", pendente: "" };
  const textoJson = JSON.stringify(resposta, null, 2);
  const cercados = [
    `\`\`\`json\n${textoJson}\n\`\`\``,
    `\`\`\`\n${textoJson}\n\`\`\``,
    `  \`\`\`JSON  \r\n${textoJson}\r\n\`\`\`  `,
  ];
  for (const text of cercados) {
    assert.deepEqual(interpretarSaida(saidaDeEventos([linhaDeTexto(text)]), contexto), resposta);
  }
});

test("prazo esgotado vira ErroDePrazoDoAdaptador, mesmo com código e stdout", () => {
  const saida = saidaDeEventos([linhaDeTexto('{"status":"PRONTO","resumo":"a","pendente":""}')], { prazoEsgotado: true, codigo: null });
  assert.throws(
    () => interpretarSaida(saida, contexto),
    (erro) => erro instanceof ErroDePrazoDoAdaptador && erro.cli === "opencode" && erro.prazoEmMs === 1000 && erro.registro === "r.log",
  );
});

test("código diferente de zero vira ErroDeSaidaDoAdaptador com o código", () => {
  assert.throws(
    () => interpretarSaida({ codigo: 3, stdout: "", prazoEsgotado: false }, contexto),
    (erro) => erro instanceof ErroDeSaidaDoAdaptador && erro.cli === "opencode" && erro.codigo === 3 && erro.registro === "r.log",
  );
  assert.throws(() => interpretarSaida({ codigo: null, stdout: "", prazoEsgotado: false }, contexto), ErroDeSaidaDoAdaptador);
});

test("saída vazia ou sem evento type text (ou com texto vazio) vira ErroDeRespostaDoAdaptador", () => {
  const casos = [
    "",
    "\n  \n",
    JSON.stringify({ type: "step_start" }),
    JSON.stringify({ type: "text", part: { text: "   " } }),
    JSON.stringify({ type: "text", part: {} }),
    [linhaDeTexto('{"status":"PRONTO","resumo":"r","pendente":""}'), JSON.stringify({ type: "text", part: { text: "" } })].join("\n"),
  ];
  for (const stdout of casos) {
    assert.throws(() => interpretarSaida({ codigo: 0, stdout, prazoEsgotado: false }, contexto), ErroDeRespostaDoAdaptador);
  }
});

test("linha não-JSON ou truncada no stdout vira ErroDeRespostaDoAdaptador", () => {
  for (const stdout of ["lixo", '{"type":"text","part":{"text":"{', `${linhaDeTexto('{"status":"PRONTO","resumo":"r","pendente":""}')}\n{"type":"text","part":`]) {
    assert.throws(() => interpretarSaida({ codigo: 0, stdout, prazoEsgotado: false }, contexto), ErroDeRespostaDoAdaptador);
  }
});

test("texto que não é JSON ou JSON fora do esquema vira ErroDeRespostaDoAdaptador", () => {
  const textosInvalidos = [
    "resposta em texto puro",
    'Aqui está:\n```json\n{"status":"PRONTO","resumo":"r","pendente":""}\n```',
    "null",
    "[]",
    "{}",
    JSON.stringify({ status: "OK", resumo: "r", pendente: "" }),
    JSON.stringify({ status: "PRONTO", resumo: 1, pendente: "" }),
    JSON.stringify({ status: "PRONTO", resumo: "r" }),
  ];
  for (const text of textosInvalidos) {
    assert.throws(
      () => interpretarSaida(saidaDeEventos([linhaDeTexto(text)]), contexto),
      (erro) => erro instanceof ErroDeRespostaDoAdaptador && erro.cli === "opencode" && erro.registro === "r.log",
    );
  }
});
