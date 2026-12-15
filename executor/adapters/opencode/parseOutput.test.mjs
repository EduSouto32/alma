import assert from "node:assert/strict";
import { test } from "node:test";
import { AdapterTimeoutError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { parseOutput } from "./parseOutput.mjs";

const context = { registro: "r.log", prazoEmMs: 1000 };
const textLine = (text) => JSON.stringify({ type: "text", part: { text } });
const outputOfEvents = (events, changes = {}) => ({
  codigo: 0,
  prazoEsgotado: false,
  stdout: events.map((e) => (typeof e === "string" ? e : JSON.stringify(e))).join("\n"),
  ...changes,
});

test("reads the part.text of the last type text event, ignoring earlier and later events of other types", () => {
  const response = { status: "PRONTO", resumo: "found in src/a.mjs:10", pendente: "" };
  const output = outputOfEvents([
    { type: "step_start", part: {} },
    { type: "text", part: { text: "I will check the files first" } },
    { type: "tool_use", part: { tool: "read" } },
    { type: "text", part: { text: JSON.stringify(response) } },
    { type: "step_finish", part: { reason: "stop" } },
  ]);
  assert.deepEqual(parseOutput(output, context), response);
});

test("accepts the three statuses of the schema", () => {
  for (const status of ["PRONTO", "BLOQUEADO", "FALTA_CONTEXTO"]) {
    const output = outputOfEvents([textLine(JSON.stringify({ status, resumo: "r", pendente: "p" }))]);
    assert.equal(parseOutput(output, context).status, status);
  }
});

test("accepts JSON inside a code fence (with json, no language, CRLF and backticks inside the summary)", () => {
  const response = { status: "PRONTO", resumo: "see ```snippet``` in a.mjs:1", pendente: "" };
  const jsonText = JSON.stringify(response, null, 2);
  const fenced = [
    `\`\`\`json\n${jsonText}\n\`\`\``,
    `\`\`\`\n${jsonText}\n\`\`\``,
    `  \`\`\`JSON  \r\n${jsonText}\r\n\`\`\`  `,
  ];
  for (const text of fenced) {
    assert.deepEqual(parseOutput(outputOfEvents([textLine(text)]), context), response);
  }
});

test("an exhausted deadline becomes an AdapterTimeoutError, even with a code and stdout", () => {
  const output = outputOfEvents([textLine('{"status":"PRONTO","resumo":"a","pendente":""}')], { prazoEsgotado: true, codigo: null });
  assert.throws(
    () => parseOutput(output, context),
    (error) => error instanceof AdapterTimeoutError && error.cli === "opencode" && error.prazoEmMs === 1000 && error.registro === "r.log",
  );
});

test("a non-zero exit code becomes an AdapterOutputError with the code", () => {
  assert.throws(
    () => parseOutput({ codigo: 3, stdout: "", prazoEsgotado: false }, context),
    (error) => error instanceof AdapterOutputError && error.cli === "opencode" && error.codigo === 3 && error.registro === "r.log",
  );
  assert.throws(() => parseOutput({ codigo: null, stdout: "", prazoEsgotado: false }, context), AdapterOutputError);
});

test("empty output, or output without a type text event (or with empty text), becomes an AdapterResponseError", () => {
  const cases = [
    "",
    "\n  \n",
    JSON.stringify({ type: "step_start" }),
    JSON.stringify({ type: "text", part: { text: "   " } }),
    JSON.stringify({ type: "text", part: {} }),
    [textLine('{"status":"PRONTO","resumo":"r","pendente":""}'), JSON.stringify({ type: "text", part: { text: "" } })].join("\n"),
  ];
  for (const stdout of cases) {
    assert.throws(() => parseOutput({ codigo: 0, stdout, prazoEsgotado: false }, context), AdapterResponseError);
  }
});

test("a non-JSON or truncated line in stdout becomes an AdapterResponseError", () => {
  for (const stdout of ["junk", '{"type":"text","part":{"text":"{', `${textLine('{"status":"PRONTO","resumo":"r","pendente":""}')}\n{"type":"text","part":`]) {
    assert.throws(() => parseOutput({ codigo: 0, stdout, prazoEsgotado: false }, context), AdapterResponseError);
  }
});

test("text that is not JSON, or JSON outside the schema, becomes an AdapterResponseError", () => {
  const invalidTexts = [
    "response in plain text",
    'Here it is:\n```json\n{"status":"PRONTO","resumo":"r","pendente":""}\n```',
    "null",
    "[]",
    "{}",
    JSON.stringify({ status: "OK", resumo: "r", pendente: "" }),
    JSON.stringify({ status: "PRONTO", resumo: 1, pendente: "" }),
    JSON.stringify({ status: "PRONTO", resumo: "r" }),
  ];
  for (const text of invalidTexts) {
    assert.throws(
      () => parseOutput(outputOfEvents([textLine(text)]), context),
      (error) => error instanceof AdapterResponseError && error.cli === "opencode" && error.registro === "r.log",
    );
  }
});
